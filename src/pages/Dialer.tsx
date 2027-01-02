import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Play,
  Pause,
  Square,
  Plus,
  Loader2,
  Voicemail,
  Sparkles,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Radio,
  Flame,
  RotateCcw,
  UserPlus,
  PhoneCall,
  Clock,
  CheckCircle2,
  X,
  Hash,
  Delete,
  Phone,
  Wifi,
  FileSpreadsheet,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import { useWorkspace } from '../lib/workspace';
import {
  addContactToList,
  claimNextContact,
  claimSpecificContact,
  createDialListWithContacts,
  fetchBlockedDncPhones,
  fetchCalls,
  fetchListContacts,
  fetchLists,
  fetchWorkspaceSettings,
  markCallInProgress,
  normalizePhone,
  requeueUnansweredContacts,
  SAMPLE_FLORIDA_CONTACTS,
  saveCallDisposition,
  skipActiveContact,
  upsertAgentPresence,
} from '../lib/db';
import { analyzeCallWithAi, fetchTwilioStatus, type CallCoachResponse } from '../lib/ai';
import { downloadAppointmentIcs } from '../lib/calendar';
import { softphoneAudio } from '../lib/softphone';
import { friendlyTwilioError, isFictionalUsNumber, twilioVoiceClient } from '../lib/twilioVoice';
import { focusElement } from '../lib/scrollFocus';
import {
  EMPTY_CHECKS,
  EMPTY_DISPO,
  isLeadQualified,
  type AiProviderStyle,
  type CallLog,
  type Contact,
  type DialList,
  type DispositionDraft,
  type QualificationChecks,
} from '../types';
import { PageHeader } from '../components/PageHeader';
import { LiveDock, type DialPhase } from '../components/LiveDock';
import { CallScript } from '../components/CallScript';
import { SpreadsheetImportModal } from '../components/SpreadsheetImportModal';
import { DispositionPanel } from '../components/DispositionPanel';
import { TalkingPoints } from '../components/TalkingPoints';
import { MiniMap } from '../components/MiniMap';
import { Attachments } from '../components/Attachments';
import { ContactStatusText, OutcomeText, ProgressBar } from '../components/StatusLabels';

interface ActiveSession {
  list: DialList;
  contact: Contact;
  call: CallLog;
}

type DialingMode = 'predictive' | 'progressive' | 'preview';
type QueueTab = 'up_next' | 'callback' | 'in_progress' | 'completed';

const CALLER_ID_STORAGE_KEY = 'renova_caller_id';

function readSavedCallerId(): string {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(CALLER_ID_STORAGE_KEY) || '' : '';
  } catch {
    return '';
  }
}

function saveCallerIdPref(num: string): void {
  try {
    if (typeof window !== 'undefined' && num) {
      window.localStorage.setItem(CALLER_ID_STORAGE_KEY, num);
    }
  } catch {
    // ignore storage errors
  }
}

function isWithinCallingHours(start = '08:00', end = '20:30'): boolean {
  const parse = (hhmm: string, fallback: number) => {
    const [h, m] = String(hhmm || '').split(':').map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return fallback;
    return h * 60 + m;
  };
  const now = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  const s = parse(start, 8 * 60);
  const e = parse(end, 20 * 60 + 30);
  return mins >= s && mins <= e;
}

function formatShortCallback(iso: string): string {
  if (!iso) return 'Callback due now';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const due = d.getTime() <= Date.now();
  const label = d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  return due ? `Due · ${label}` : label;
}

export function Dialer() {
  const { profile } = useAuth();
  const { trade, settings: wsSettings } = useWorkspace();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramListId = searchParams.get('listId') || '';
  const paramContactId = searchParams.get('contactId') || '';

  const [lists, setLists] = useState<DialList[]>([]);
  const [listId, setListId] = useState(paramListId);
  const [queueContacts, setQueueContacts] = useState<Contact[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(false);
  const [queueTab, setQueueTab] = useState<QueueTab>('up_next');
  const [dncPhones, setDncPhones] = useState<Set<string>>(() => new Set());

  // Inline quick-add contact to queue
  const [showAddForm, setShowAddForm] = useState(false);
  const [addName, setAddName] = useState('');
  const [addPhone, setAddPhone] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addAddress, setAddAddress] = useState('');
  const [addingContact, setAddingContact] = useState(false);
  const [requeueing, setRequeueing] = useState(false);
  const [dialingContactId, setDialingContactId] = useState<string | null>(null);

  // Ad-Hoc Quick-Dial Keypad
  const [quickDialOpen, setQuickDialOpen] = useState(false);
  const [quickDialPhone, setQuickDialPhone] = useState('');
  const [quickDialName, setQuickDialName] = useState('');
  const [quickDialBusy, setQuickDialBusy] = useState(false);

  // Excel / CSV Calling List Importer
  const [importOpen, setImportOpen] = useState(false);

  const [callerIds, setCallerIds] = useState<string[]>(['+1 (813) 555-0194']);
  const [callerId, setCallerId] = useState<string>(() => readSavedCallerId() || '+1 (813) 555-0194');
  const [voiceMode, setVoiceMode] = useState<'twilio_live' | 'browser_softphone'>('browser_softphone');
  const [aiStyle, setAiStyle] = useState<AiProviderStyle>('gemini_conversational');

  // Multi-Line Power Dialer configuration
  const [lineCount, setLineCount] = useState<1 | 2 | 3 | 4>(2);
  const [dialMode, setDialMode] = useState<DialingMode>('progressive');
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [vmBusy, setVmBusy] = useState(false);

  // Live AI Call Coach & Objection Handler
  const [objectionInput, setObjectionInput] = useState('');
  const [coachBusy, setCoachBusy] = useState(false);
  const [coachResult, setCoachResult] = useState<CallCoachResponse | null>(null);

  const [todayStats, setTodayStats] = useState({ calls: 0, connected: 0, appointments: 0 });
  const [loadingInit, setLoadingInit] = useState(true);
  const [seedingSample, setSeedingSample] = useState(false);

  const [phase, setPhase] = useState<DialPhase>('idle');
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [dispo, setDispo] = useState<DispositionDraft>(EMPTY_DISPO);
  const [checks, setChecks] = useState<QualificationChecks>(EMPTY_CHECKS);
  const [muted, setMuted] = useState(false);
  const [held, setHeld] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [saving, setSaving] = useState(false);
  const [noAnswerBusy, setNoAnswerBusy] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);

  const ringTimeoutRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const statusPollRef = useRef<number | null>(null);
  const countdownListRef = useRef<DialList | null>(null);
  const dialNextRef = useRef<((targetList?: DialList) => Promise<void>) | null>(null);
  const activeCallIdRef = useRef<string | null>(null);
  const releaseRef = useRef<{ session: ActiveSession | null; phase: DialPhase }>({
    session: null,
    phase: 'idle',
  });
  releaseRef.current = { session, phase };
  activeCallIdRef.current = session?.call.id || null;

  const clearTimers = useCallback(() => {
    if (ringTimeoutRef.current !== null) {
      window.clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (statusPollRef.current !== null) {
      window.clearTimeout(statusPollRef.current);
      statusPollRef.current = null;
    }
    softphoneAudio.stopRinging();
  }, []);

  useEffect(() => {
    let active = true;
    void fetchTwilioStatus()
      .then(async (status) => {
        if (!active) return;
        setVoiceMode(status.mode);
        if (status.mode === 'twilio_live') {
          const verified = await twilioVoiceClient.fetchCallerIds().catch(() => ({
            configured: false,
            default: '',
            numbers: [],
          }));
          if (!active) return;
          const nums = verified.numbers.map((n) => n.number).filter(Boolean);
          if (status.defaultCallerId && !nums.includes(status.defaultCallerId)) {
            nums.unshift(status.defaultCallerId);
          }
          if (nums.length > 0) {
            setCallerIds((prev) => Array.from(new Set([...nums, ...prev])));
            const savedPref = readSavedCallerId();
            setCallerId((prev) => {
              const next = nums.includes(savedPref)
                ? savedPref
                : nums.includes(prev)
                  ? prev
                  : verified.default || status.defaultCallerId || nums[0];
              saveCallerIdPref(next);
              return next;
            });
          }
        }
      })
      .catch(() => {
        if (active) setVoiceMode('browser_softphone');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
      twilioVoiceClient.destroy();
      const current = releaseRef.current;
      if (current.session && current.phase === 'ringing') {
        void skipActiveContact(
          current.session.list,
          current.session.contact,
          current.session.call
        ).catch(() => undefined);
      }
    };
  }, [clearTimers]);

  // Announce agent online/available on mount when entering the Dialer
  useEffect(() => {
    if (!profile) return;
    void upsertAgentPresence(profile, { status: 'available' }).catch(() => undefined);
  }, [profile]);

  // Pause/resume live call timer when Hold toggles
  useEffect(() => {
    if (phase === 'live' && !held) {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => {
        setSeconds((s) => s + 1);
      }, 1000);
      return () => {
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
      };
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, [phase, held]);

  const loadQueue = useCallback(async (targetListId: string) => {
    if (!targetListId) {
      setQueueContacts([]);
      return;
    }
    setLoadingQueue(true);
    try {
      const rows = await fetchListContacts(targetListId);
      setQueueContacts(rows);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load call queue.');
    } finally {
      setLoadingQueue(false);
    }
  }, []);

  const loadWorkspaceData = useCallback(
    async (preferredListId?: string): Promise<DialList[]> => {
      if (!profile) return [];
      try {
        const [fetchedLists, settings, recentCalls, blocked] = await Promise.all([
          fetchLists(profile),
          fetchWorkspaceSettings(),
          fetchCalls(profile),
          fetchBlockedDncPhones(profile),
        ]);
        setLists(fetchedLists);
        setDncPhones(blocked);

        const desired = preferredListId || paramListId;
        setListId((prev) => {
          if (desired && fetchedLists.some((l) => l.id === desired)) return desired;
          if (prev && fetchedLists.some((l) => l.id === prev)) return prev;
          return fetchedLists[0]?.id || '';
        });

        if (settings.callerIds.length > 0) {
          setCallerIds(settings.callerIds);
          setCallerId((prev) =>
            settings.callerIds.includes(prev) ? prev : settings.defaultCallerId || settings.callerIds[0]
          );
        }
        setAiStyle(settings.aiProvider);

        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);
        const todays = recentCalls.filter(
          (c) => c.createdAt && new Date(c.createdAt).getTime() >= startOfDay.getTime()
        );
        setTodayStats({
          calls: todays.length,
          connected: todays.filter(
            (c) =>
              c.duration > 0 ||
              ['interested', 'appointment', 'callback', 'not_interested'].includes(c.outcome)
          ).length,
          appointments: todays.filter((c) => c.outcome === 'appointment').length,
        });
        return fetchedLists;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Unable to load dialer workspace.');
        return [];
      } finally {
        setLoadingInit(false);
      }
    },
    [paramListId, profile]
  );

  useEffect(() => {
    void loadWorkspaceData(paramListId || undefined);
  }, [loadWorkspaceData, paramListId]);

  useEffect(() => {
    if (listId) {
      void loadQueue(listId);
    } else {
      setQueueContacts([]);
    }
  }, [listId, loadQueue]);

  const activeList = useMemo(
    () => lists.find((l) => l.id === listId) || null,
    [lists, listId]
  );

  const enforceDnc = wsSettings.compliance?.enforceDnc !== false;
  const callingHoursStart = wsSettings.compliance?.callingHoursStart || '08:00';
  const callingHoursEnd = wsSettings.compliance?.callingHoursEnd || '20:30';
  const callingWindow = `${callingHoursStart}–${callingHoursEnd}`;
  const outsideCallingHours = !isWithinCallingHours(callingHoursStart, callingHoursEnd);

  const isPhoneDnc = useCallback(
    (phone: string) => {
      if (dncPhones.size === 0) return false;
      const key = normalizePhone(phone);
      return key.length >= 7 && dncPhones.has(key);
    },
    [dncPhones]
  );

  // Ordered Up-Next queue: due callbacks first, then pending contacts
  const upNextContacts = useMemo(() => {
    const now = Date.now();
    const dueCallbacks = queueContacts
      .filter((c) => {
        if (c.status !== 'callback') return false;
        if (!c.callbackAt) return true;
        const t = new Date(c.callbackAt).getTime();
        return Number.isNaN(t) || t <= now;
      })
      .sort((a, b) => (a.callbackAt || '').localeCompare(b.callbackAt || ''));

    const pending = queueContacts.filter((c) => c.status === 'pending');
    return [...dueCallbacks, ...pending];
  }, [queueContacts]);

  const callbackContacts = useMemo(
    () =>
      queueContacts
        .filter((c) => c.status === 'callback')
        .sort((a, b) => (a.callbackAt || '').localeCompare(b.callbackAt || '')),
    [queueContacts]
  );

  const inProgressContacts = useMemo(
    () => queueContacts.filter((c) => c.status === 'in_progress'),
    [queueContacts]
  );

  const completedContacts = useMemo(
    () => queueContacts.filter((c) => c.status === 'completed'),
    [queueContacts]
  );

  const displayedQueue = useMemo(() => {
    if (queueTab === 'callback') return callbackContacts;
    if (queueTab === 'in_progress') return inProgressContacts;
    if (queueTab === 'completed') return completedContacts;
    return upNextContacts;
  }, [callbackContacts, completedContacts, inProgressContacts, queueTab, upNextContacts]);

  const unansweredCount = useMemo(
    () =>
      queueContacts.filter(
        (c) =>
          c.status === 'in_progress' ||
          (c.status === 'completed' && ['no_answer', 'busy', 'voicemail', ''].includes(c.outcome))
      ).length,
    [queueContacts]
  );

  const deepLinkContact = useMemo(
    () => (paramContactId ? queueContacts.find((c) => c.id === paramContactId) || null : null),
    [paramContactId, queueContacts]
  );

  const startRingingSession = useCallback(
    (listToUse: DialList, contact: Contact, call: CallLog) => {
      clearTimers();
      setCountdown(null);
      countdownListRef.current = null;
      twilioVoiceClient.disconnect();
      setDispo(EMPTY_DISPO);
      setChecks(EMPTY_CHECKS);
      setCoachResult(null);
      setObjectionInput('');
      setMuted(false);
      setHeld(false);
      setSeconds(0);
      activeCallIdRef.current = call.id;
      setSession({ list: listToUse, contact, call });
      setPhase('ringing');
      softphoneAudio.startRinging();
      focusElement('dialer-live-dock', { block: 'start', highlight: true, delayMs: 40 });

      if (profile) {
        void upsertAgentPresence(profile, {
          status: 'ringing',
          activeCallId: call.id,
          activeContactName: contact.name || contact.phone,
          activePhone: contact.phone,
          activeListName: listToUse.name,
          activeLineCount: lineCount,
          dialMode,
        }).catch(() => undefined);
      }

      const scheduleSimulatedAnswer = () => {
        if (dialMode === 'preview') return;
        const delayMs = dialMode === 'predictive' ? 1600 : 2300;
        ringTimeoutRef.current = window.setTimeout(() => {
          if (activeCallIdRef.current !== call.id) return;
          softphoneAudio.playConnected();
          setPhase('live');
          void markCallInProgress(call.id).catch(() => undefined);
          if (profile) {
            void upsertAgentPresence(profile, {
              status: 'on_call',
              activeCallId: call.id,
              activeContactName: contact.name || contact.phone,
              activePhone: contact.phone,
              activeListName: listToUse.name,
              activeLineCount: lineCount,
              dialMode,
            }).catch(() => undefined);
          }
        }, delayMs);
      };

      if (voiceMode === 'twilio_live') {
        void twilioVoiceClient
          .connect({
            to: contact.phone,
            from: callerId,
            callId: call.id,
            onAccept: () => {
              if (activeCallIdRef.current !== call.id) return;
              softphoneAudio.stopRinging();
              setHeld(false);
              setPhase('live');
              void markCallInProgress(call.id).catch(() => undefined);
              if (profile) {
                void upsertAgentPresence(profile, {
                  status: 'on_call',
                  activeCallId: call.id,
                  activeContactName: contact.name || contact.phone,
                  activePhone: contact.phone,
                  activeListName: listToUse.name,
                  activeLineCount: lineCount,
                  dialMode,
                }).catch(() => undefined);
              }
            },
            onDisconnect: () => {
              if (activeCallIdRef.current !== call.id) return;
              clearTimers();
              const curPhase = releaseRef.current.phase;
              if (curPhase === 'ringing' || curPhase === 'live') {
                setHeld(false);
                setPhase('wrapup');
                focusElement('dialer-disposition', { block: 'center', highlight: true, delayMs: 60 });
                if (profile) {
                  void upsertAgentPresence(profile, {
                    status: 'wrap_up',
                    activeCallId: call.id,
                    activeContactName: contact.name || contact.phone,
                    activePhone: contact.phone,
                    activeListName: listToUse.name,
                    activeLineCount: lineCount,
                    dialMode,
                  }).catch(() => undefined);
                }
                statusPollRef.current = window.setTimeout(() => {
                  void twilioVoiceClient.fetchCallStatus(call.id).then((st) => {
                    if (!st?.found || activeCallIdRef.current !== call.id) return;
                    if (st.duration > 0) {
                      setSeconds((prev) => Math.max(prev, st.duration));
                    }
                    if (st.status === 'no-answer' || st.status === 'failed') {
                      setDispo((prev) => (prev.outcome ? prev : { ...prev, outcome: 'no_answer' }));
                    } else if (st.status === 'busy') {
                      setDispo((prev) => (prev.outcome ? prev : { ...prev, outcome: 'busy' }));
                    }
                  });
                }, 1800);
              }
            },
            onError: (msg) => {
              if (isFictionalUsNumber(contact.phone)) {
                toast.warning(
                  `${contact.phone} is a sample 555-01xx number and cannot connect on a live carrier. Import a real Excel/CSV list or dial a real number.`
                );
                return;
              }
              toast.error(`Twilio Voice: ${msg}`);
            },
          })
          .catch((err) => {
            if (activeCallIdRef.current !== call.id) return;
            toast.warning(
              `Twilio unavailable (${friendlyTwilioError(err)}). Using Browser Softphone.`
            );
            scheduleSimulatedAnswer();
          });
        return;
      }

      scheduleSimulatedAnswer();
    },
    [callerId, clearTimers, dialMode, lineCount, profile, voiceMode]
  );

  const dialNext = useCallback(
    async (targetList?: DialList) => {
      const listToUse = targetList || activeList;
      if (!profile || !listToUse) {
        toast.error('Select a dialing list first.');
        return;
      }
      setCountdown(null);
      countdownListRef.current = null;
      setPhase('connecting');

      try {
        const result = await claimNextContact(
          listToUse,
          profile,
          callerId,
          enforceDnc ? dncPhones : undefined
        );
        if (result.skippedDnc > 0) {
          toast.warning(
            `DNC Guard auto-suppressed ${result.skippedDnc} contact${result.skippedDnc === 1 ? '' : 's'} on the Do Not Call list.`
          );
        }
        if (!result.contact || !result.call) {
          setSession(null);
          setPhase('done');
          toast.info('Queue complete — no eligible pending contacts or due callbacks remaining.');
          await Promise.all([loadWorkspaceData(listToUse.id), loadQueue(listToUse.id)]);
          return;
        }

        startRingingSession(listToUse, result.contact, result.call);
        void loadQueue(listToUse.id);
      } catch (err) {
        setPhase('idle');
        toast.error(err instanceof Error ? err.message : 'Could not pull next contact.');
      }
    },
    [activeList, callerId, dncPhones, enforceDnc, loadQueue, loadWorkspaceData, profile, startRingingSession]
  );

  dialNextRef.current = dialNext;

  // 3-second auto-dial countdown timer between completed calls
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      const target = countdownListRef.current || undefined;
      countdownListRef.current = null;
      setCountdown(null);
      void dialNextRef.current?.(target);
      return;
    }
    const id = window.setTimeout(() => {
      setCountdown((prev) => (prev === null ? null : prev - 1));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [countdown]);

  const handleDialSpecific = async (contact: Contact) => {
    if (!profile || !activeList) return;
    if (enforceDnc && isPhoneDnc(contact.phone)) {
      toast.error(`${contact.name || contact.phone} is suppressed by the DNC list.`);
      return;
    }
    if (phase !== 'idle' && phase !== 'done') {
      toast.info('Finish or end the active call before dialing another contact.');
      return;
    }
    setCountdown(null);
    countdownListRef.current = null;
    setDialingContactId(contact.id);
    try {
      const { contact: claimed, call } = await claimSpecificContact(
        activeList,
        contact,
        profile,
        callerId
      );
      startRingingSession(activeList, claimed, call);
      await loadQueue(activeList.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to dial selected contact.');
    } finally {
      setDialingContactId(null);
    }
  };

  const handleSimulateAnswer = () => {
    if (phase !== 'ringing') return;
    if (ringTimeoutRef.current !== null) {
      window.clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    softphoneAudio.playConnected();
    setHeld(false);
    setPhase('live');
    if (session) {
      void markCallInProgress(session.call.id).catch(() => undefined);
      if (profile) {
        void upsertAgentPresence(profile, {
          status: 'on_call',
          activeCallId: session.call.id,
          activeContactName: session.contact.name || session.contact.phone,
          activePhone: session.contact.phone,
          activeListName: session.list.name,
          activeLineCount: lineCount,
          dialMode,
        }).catch(() => undefined);
      }
    }
  };

  const handleHangup = () => {
    clearTimers();
    twilioVoiceClient.disconnect();
    setHeld(false);
    softphoneAudio.playHangup();
    setPhase('wrapup');
    focusElement('dialer-disposition', { block: 'center', highlight: true, delayMs: 60 });
    if (profile && session) {
      void upsertAgentPresence(profile, {
        status: 'wrap_up',
        activeCallId: session.call.id,
        activeContactName: session.contact.name || session.contact.phone,
        activePhone: session.contact.phone,
        activeListName: session.list.name,
        activeLineCount: lineCount,
        dialMode,
      }).catch(() => undefined);
    }
  };

  const handleQuickNoAnswer = async () => {
    if (!profile || !session) return;
    clearTimers();
    twilioVoiceClient.disconnect();
    setHeld(false);
    softphoneAudio.playHangup();
    setNoAnswerBusy(true);
    try {
      await saveCallDisposition({
        user: profile,
        list: session.list,
        contact: session.contact,
        call: session.call,
        outcome: 'no_answer',
        notes: dispo.notes || 'No answer on outbound attempt.',
        duration: seconds,
        callStatus: 'no_answer',
      });
      toast.success(`Logged No answer for ${session.contact.name || session.contact.phone}.`);
      const targetId = session.list.id;
      setSession(null);
      setPhase('idle');
      setSeconds(0);
      const freshLists = await loadWorkspaceData(targetId);
      const freshList = freshLists.find((l) => l.id === targetId);
      const remaining = freshList ? freshList.pendingCount + freshList.callbackCount : 0;
      if (autoAdvance && freshList && remaining > 0) {
        countdownListRef.current = freshList;
        setCountdown(3);
      } else {
        setPhase(freshList && remaining === 0 ? 'done' : 'idle');
        void upsertAgentPresence(profile, { status: 'available' }).catch(() => undefined);
        await loadQueue(targetId);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to log no answer.');
    } finally {
      setNoAnswerBusy(false);
    }
  };

  const handleVoicemailDrop = async () => {
    if (!profile || !session) return;
    clearTimers();
    twilioVoiceClient.disconnect();
    setHeld(false);
    softphoneAudio.playHangup();
    setVmBusy(true);
    try {
      const repFirst = (profile.name || 'Sam').split(' ')[0];
      const vmText = trade.voicemailDropScript
        .replace(/\{\{rep\}\}/g, repFirst)
        .replace(
          /\{\{company\}\}/g,
          wsSettings.companyName &&
          wsSettings.companyName !== 'AutoDialer Pro Services' &&
          wsSettings.companyName !== 'Florida Roof Advisors'
            ? wsSettings.companyName
            : 'Renova Restoration & Roofing'
        );
      await saveCallDisposition({
        user: profile,
        list: session.list,
        contact: session.contact,
        call: session.call,
        outcome: 'voicemail',
        notes: `Voicemail drop delivered: "${vmText}"`,
        duration: seconds,
        callStatus: 'completed',
      });
      toast.success(
        `Voicemail drop sent to ${session.contact.name || session.contact.phone}.${autoAdvance ? ' Next call in 3s…' : ''}`
      );
      const targetId = session.list.id;
      setSession(null);
      setPhase('idle');
      setSeconds(0);
      const freshLists = await loadWorkspaceData(targetId);
      const freshList = freshLists.find((l) => l.id === targetId);
      const remaining = freshList ? freshList.pendingCount + freshList.callbackCount : 0;
      if (autoAdvance && freshList && remaining > 0) {
        countdownListRef.current = freshList;
        setCountdown(3);
      } else {
        setPhase(freshList && remaining === 0 ? 'done' : 'idle');
        void upsertAgentPresence(profile, { status: 'available' }).catch(() => undefined);
        await loadQueue(targetId);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to drop voicemail.');
    } finally {
      setVmBusy(false);
    }
  };

  const handleRunAiCoach = async (customObjection?: string) => {
    const obj = (customObjection ?? objectionInput).trim();
    if (!dispo.notes.trim() && !obj) {
      toast.error('Type call notes or enter a homeowner objection first.');
      return;
    }
    setCoachBusy(true);
    try {
      const res = await analyzeCallWithAi({
        notes: dispo.notes,
        contactName: session?.contact.name || 'Homeowner',
        tradeName: trade.name,
        objection: obj,
      });
      setCoachResult(res);
      toast.success(`AI Coach scored lead ${res.leadScore}/100 (${res.temperature.toUpperCase()}).`);
      focusElement('dialer-ai-coach-result', { block: 'nearest', highlight: true, delayMs: 80 });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'AI Coach unavailable.');
    } finally {
      setCoachBusy(false);
    }
  };

  const handleSaveDisposition = async (advance: boolean) => {
    if (!profile || !session || !dispo.outcome) return;
    clearTimers();
    twilioVoiceClient.disconnect();
    setHeld(false);
    setMuted(false);
    setSaving(true);
    try {
      const savedCall = session.call;
      const savedContact = session.contact;
      const savedOutcome = dispo.outcome;
      const savedDispo = { ...dispo };
      const { leadCreated } = await saveCallDisposition({
        user: profile,
        list: session.list,
        contact: savedContact,
        call: savedCall,
        outcome: savedOutcome,
        notes: savedDispo.notes,
        duration: seconds,
        callbackAt: savedDispo.callbackAt,
        appointmentAt: savedDispo.appointmentAt,
        callStatus: 'completed',
      });

      if (savedOutcome === 'appointment') {
        const companyLabel =
          wsSettings.companyName &&
          wsSettings.companyName !== 'AutoDialer Pro Services' &&
          wsSettings.companyName !== 'Florida Roof Advisors'
            ? wsSettings.companyName
            : 'Renova Restoration & Roofing';
        toast.success(
          leadCreated
            ? `${trade.appointmentLabel} booked and promoted to Leads.`
            : `${trade.appointmentLabel} booked.`,
          {
            duration: 12000,
            action: {
              label: 'Add to calendar',
              onClick: () =>
                downloadAppointmentIcs({
                  id: savedCall.id,
                  title: trade.appointmentLabel,
                  customerName: savedContact.name || savedContact.phone,
                  address: savedContact.address,
                  phone: savedContact.phone,
                  notes: savedDispo.notes,
                  whenIso: savedDispo.appointmentAt,
                  assignedTo: profile.name,
                  companyName: companyLabel,
                }),
            },
          }
        );
      } else {
        toast.success(
          leadCreated
            ? 'Outcome saved and promoted to Leads.'
            : savedOutcome === 'do_not_call'
              ? 'Contact added to DNC Guard suppression list.'
              : 'Call disposition saved.'
        );
      }
      const targetId = session.list.id;
      setSession(null);
      setPhase('idle');
      setDispo(EMPTY_DISPO);
      setChecks(EMPTY_CHECKS);
      setCoachResult(null);
      setSeconds(0);
      const freshLists = await loadWorkspaceData(targetId);
      const freshList = freshLists.find((l) => l.id === targetId);
      const remaining = freshList ? freshList.pendingCount + freshList.callbackCount : 0;

      if (advance && freshList && remaining > 0) {
        countdownListRef.current = freshList;
        setCountdown(3);
      } else {
        setPhase(freshList && remaining === 0 ? 'done' : 'idle');
        void upsertAgentPresence(profile, { status: 'available' }).catch(() => undefined);
        await loadQueue(targetId);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save disposition.');
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    if (!session) return;
    clearTimers();
    twilioVoiceClient.disconnect();
    setHeld(false);
    setMuted(false);
    setSaving(true);
    try {
      const targetId = session.list.id;
      await skipActiveContact(session.list, session.contact, session.call);
      toast.info('Contact returned to queue.');
      setSession(null);
      setPhase('idle');
      setDispo(EMPTY_DISPO);
      setChecks(EMPTY_CHECKS);
      setCoachResult(null);
      setSeconds(0);
      if (profile) {
        void upsertAgentPresence(profile, { status: 'available' }).catch(() => undefined);
      }
      await Promise.all([loadWorkspaceData(targetId), loadQueue(targetId)]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to skip contact.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddContactToQueue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !activeList) {
      toast.error('Select a dialing list before adding a contact.');
      return;
    }
    setAddingContact(true);
    try {
      const created = await addContactToList(activeList.id, profile, {
        name: addName,
        phone: addPhone,
        email: addEmail,
        address: addAddress,
      });
      toast.success(`Added ${created.name} to the dialing queue.`);
      setAddName('');
      setAddPhone('');
      setAddEmail('');
      setAddAddress('');
      setShowAddForm(false);
      setQueueTab('up_next');
      await Promise.all([loadWorkspaceData(activeList.id), loadQueue(activeList.id)]);
      focusElement('dialer-queue-panel', { block: 'nearest', highlight: true, delayMs: 80 });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add contact to queue.');
    } finally {
      setAddingContact(false);
    }
  };

  const handleRequeueUnanswered = async () => {
    if (!activeList) return;
    setRequeueing(true);
    try {
      const count = await requeueUnansweredContacts(activeList.id);
      if (count > 0) {
        toast.success(`Requeued ${count} unanswered or stuck contact${count === 1 ? '' : 's'}.`);
        setQueueTab('up_next');
      } else {
        toast.info('No unanswered or stuck contacts to requeue.');
      }
      await Promise.all([loadWorkspaceData(activeList.id), loadQueue(activeList.id)]);
      focusElement('dialer-queue-panel', { block: 'nearest', highlight: true, delayMs: 80 });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to requeue contacts.');
    } finally {
      setRequeueing(false);
    }
  };

  const handleSelectList = (nextId: string) => {
    setCountdown(null);
    countdownListRef.current = null;
    setListId(nextId);
    if (phase === 'done') setPhase('idle');
    if (nextId) {
      setSearchParams({ listId: nextId }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const handleQuickDialSubmit = async () => {
    if (!profile) return;
    if (phase !== 'idle' && phase !== 'done') {
      toast.info('Finish the current call before dialing a new number.');
      return;
    }
    setCountdown(null);
    countdownListRef.current = null;
    const digits = quickDialPhone.replace(/\D/g, '');
    if (digits.length < 7) {
      toast.error('Enter a valid phone number (at least 7 digits).');
      return;
    }
    if (enforceDnc && isPhoneDnc(quickDialPhone)) {
      toast.error(`${quickDialPhone} is suppressed by the Do Not Call list.`);
      return;
    }
    setQuickDialBusy(true);
    try {
      let targetList = activeList;
      if (!targetList) {
        const createdList = await createDialListWithContacts(
          profile,
          'Direct Keypad Calls',
          'direct-keypad.csv',
          [
            {
              name: quickDialName.trim() || quickDialPhone.trim(),
              phone: quickDialPhone.trim(),
            },
          ]
        );
        setLists((prev) => [createdList, ...prev]);
        setListId(createdList.id);
        setSearchParams({ listId: createdList.id }, { replace: true });
        const freshContacts = await fetchListContacts(createdList.id);
        setQueueContacts(freshContacts);
        const addedContact = freshContacts[0];
        if (!addedContact) throw new Error('Unable to stage contact for dialing.');
        const { contact: claimed, call } = await claimSpecificContact(
          createdList,
          addedContact,
          profile,
          callerId
        );
        setQuickDialOpen(false);
        setQuickDialPhone('');
        setQuickDialName('');
        startRingingSession(createdList, claimed, call);
        await loadQueue(createdList.id);
        return;
      }

      const added = await addContactToList(targetList.id, profile, {
        name: quickDialName.trim() || quickDialPhone.trim(),
        phone: quickDialPhone.trim(),
      });
      const { contact: claimed, call } = await claimSpecificContact(
        targetList,
        added,
        profile,
        callerId
      );
      setQuickDialOpen(false);
      setQuickDialPhone('');
      setQuickDialName('');
      startRingingSession(targetList, claimed, call);
      await Promise.all([loadWorkspaceData(targetList.id), loadQueue(targetList.id)]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to start direct call.');
    } finally {
      setQuickDialBusy(false);
    }
  };

  const handleLoadSampleList = async () => {
    if (!profile) return;
    setSeedingSample(true);
    try {
      const created = await createDialListWithContacts(
        profile,
        `${trade.shortName} Territory — Sample List`,
        'territory-sample.csv',
        SAMPLE_FLORIDA_CONTACTS
      );
      setLists((prev) => [created, ...prev]);
      handleSelectList(created.id);
      toast.success('Sample dialing list created with 6 properties.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create sample list.');
    } finally {
      setSeedingSample(false);
    }
  };

  const queueRemaining = activeList ? activeList.pendingCount + activeList.callbackCount : 0;
  const isDialing = phase === 'connecting' || phase === 'ringing' || phase === 'live';

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Multi-Line Power Dialer · ${trade.shortName}`}
        subtitle="Queue management, DNC protection, 1–4 simultaneous lines, voicemail drop, and live AI objection coaching."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isDialing && session && (
              <button
                type="button"
                disabled={vmBusy}
                onClick={() => void handleVoicemailDrop()}
                className="btn-secondary text-xs"
              >
                {vmBusy ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Voicemail size={14} className="text-[#8BF000]" />
                )}
                Voicemail Drop
              </button>
            )}
            {!isDialing && (
              <>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="btn-secondary text-xs"
                >
                  <FileSpreadsheet size={14} className="text-[#8BF000]" />
                  Import Sheet
                </button>
                <button
                  type="button"
                  onClick={() => setQuickDialOpen((v) => !v)}
                  className={`btn-secondary text-xs ${quickDialOpen ? '!border-[#8BF000] !text-[#8BF000]' : ''}`}
                >
                  <Hash size={14} />
                  Quick Dial
                </button>
              </>
            )}
            {!isDialing ? (
              <button
                type="button"
                disabled={!activeList || phase === 'wrapup'}
                onClick={() => void dialNext()}
                className="btn-primary"
              >
                <Play size={15} />
                Start {lineCount}-Line Dialing
              </button>
            ) : phase === 'connecting' ? (
              <button
                type="button"
                onClick={() => {
                  clearTimers();
                  twilioVoiceClient.disconnect();
                  setPhase('idle');
                }}
                className="btn-danger"
              >
                <Loader2 size={14} className="animate-spin" />
                Cancel
              </button>
            ) : phase === 'ringing' ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSkip()}
                className="btn-danger"
              >
                <Square size={14} />
                Stop &amp; Release
              </button>
            ) : (
              <button type="button" onClick={handleHangup} className="btn-danger">
                <Square size={14} />
                Stop &amp; Wrap Up
              </button>
            )}
          </div>
        }
      />

      {outsideCallingHours && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 flex items-center gap-2.5 text-xs text-amber-700 dark:text-amber-200">
          <AlertTriangle size={15} className="text-amber-500 shrink-0" />
          <span>
            Outside configured calling hours ({callingWindow} local time). Verify recipient consent before initiating outbound calls.
          </span>
        </div>
      )}

      {phase === 'live' && wsSettings.compliance?.requireRecordingConsent !== false && (
        <div className="rounded-xl border border-[#8BF000]/40 bg-[#8BF000]/10 px-4 py-2.5 flex items-center gap-2.5 text-xs text-[var(--text-primary)]">
          <ShieldCheck size={15} className="text-[#8BF000] shrink-0" />
          <span>
            <strong>Recording notice:</strong> Please confirm call recording disclosure with the homeowner before continuing.
          </span>
        </div>
      )}

      {deepLinkContact && (phase === 'idle' || phase === 'done') && (
        <div className="rounded-xl border border-[#8BF000]/45 bg-[#8BF000]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs space-y-0.5 min-w-0">
            <div className="font-bold text-[var(--text-primary)]">
              Ready to dial selected contact: {deepLinkContact.name || deepLinkContact.phone}
            </div>
            <div className="text-[var(--text-secondary)] font-mono">
              {deepLinkContact.phone}
              {deepLinkContact.address ? ` · ${deepLinkContact.address}` : ''}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (activeList) setSearchParams({ listId: activeList.id }, { replace: true });
              }}
              className="btn-secondary !py-1.5 !px-3 text-xs"
            >
              Dismiss
            </button>
            <button
              type="button"
              disabled={
                dialingContactId === deepLinkContact.id ||
                (enforceDnc && isPhoneDnc(deepLinkContact.phone)) ||
                (deepLinkContact.status !== 'pending' && deepLinkContact.status !== 'callback')
              }
              onClick={() => void handleDialSpecific(deepLinkContact)}
              className="btn-primary !py-1.5 !px-3.5 text-xs"
            >
              <PhoneCall size={14} />
              {deepLinkContact.status === 'completed' ? 'Already completed' : 'Dial Now'}
            </button>
          </div>
        </div>
      )}

      {quickDialOpen && !isDialing && (
        <section className="surface-panel p-5 max-w-sm space-y-3.5 border-[#8BF000]/45">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Direct Keypad Dialer
            </h3>
            <button
              type="button"
              onClick={() => setQuickDialOpen(false)}
              className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              aria-label="Close keypad"
            >
              <X size={16} />
            </button>
          </div>
          <input
            type="text"
            value={quickDialName}
            onChange={(e) => setQuickDialName(e.target.value)}
            placeholder="Contact name (optional)"
            className="field-input text-xs"
          />
          <div className="flex gap-2">
            <input
              type="tel"
              value={quickDialPhone}
              onChange={(e) => setQuickDialPhone(e.target.value)}
              placeholder="+1 (813) 555-0199"
              className="field-input font-mono text-base tracking-wide"
            />
            <button
              type="button"
              onClick={() => setQuickDialPhone((p) => p.slice(0, -1))}
              className="btn-secondary !px-3"
              aria-label="Backspace"
            >
              <Delete size={15} />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  softphoneAudio.playDigit(k);
                  setQuickDialPhone((p) => p + k);
                }}
                className="h-10 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[#8BF000] font-mono text-sm font-bold text-[var(--text-primary)] transition-colors"
              >
                {k}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={quickDialBusy}
            onClick={() => void handleQuickDialSubmit()}
            className="btn-primary w-full justify-center"
          >
            {quickDialBusy ? <Loader2 size={15} className="animate-spin" /> : <Phone size={15} />}
            Dial Number
          </button>
        </section>
      )}

      {/* Multi-Line Queue, Mode & Compliance Toolbar */}
      <div className="surface-panel p-4 space-y-4">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-end">
          <div className="space-y-1">
            <label className="field-label" htmlFor="dialer-list-select">
              Active dialing list
            </label>
            <select
              id="dialer-list-select"
              className="field-input"
              disabled={isDialing || phase === 'wrapup' || loadingInit}
              value={listId}
              onChange={(e) => handleSelectList(e.target.value)}
            >
              {lists.length === 0 && <option value="">No dialing lists yet</option>}
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.pendingCount + l.callbackCount} left / {l.totalCount})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="field-label" htmlFor="dialer-caller-id">
              Outbound caller ID
            </label>
            <select
              id="dialer-caller-id"
              className="field-input font-mono text-xs"
              disabled={isDialing}
              value={callerId}
              onChange={(e) => {
                setCallerId(e.target.value);
                saveCallerIdPref(e.target.value);
              }}
            >
              {callerIds.map((num) => (
                <option key={num} value={num}>
                  {num}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <span className="field-label">Simultaneous lines</span>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              {([1, 2, 3, 4] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={isDialing}
                  onClick={() => setLineCount(n)}
                  className={`py-1.5 rounded-lg text-xs font-bold font-mono transition-colors ${
                    lineCount === n
                      ? 'bg-[#8BF000] text-[#070A05]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {n}L
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <span className="field-label">Dialing mode</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              {(['predictive', 'progressive', 'preview'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={isDialing}
                  onClick={() => setDialMode(m)}
                  className={`py-1.5 rounded-lg text-[11px] font-bold capitalize transition-colors ${
                    dialMode === m
                      ? 'bg-[#8BF000] text-[#070A05]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Multi-Line Live Deck + Auto-Advance + Compliance Bar */}
        <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {Array.from({ length: lineCount }, (_, idx) => {
              const lineNum = idx + 1;
              const isPrimary = lineNum === 1;
              const queuedPreview = isPrimary ? session?.contact : upNextContacts[idx - 1];
              const statusLabel =
                phase === 'idle'
                  ? upNextContacts[idx]
                    ? `Up next: ${(upNextContacts[idx].name || upNextContacts[idx].phone).split(' ')[0]}`
                    : 'Ready'
                  : phase === 'done'
                    ? 'Queue complete'
                    : isPrimary
                      ? phase === 'connecting'
                        ? 'Connecting…'
                        : phase === 'live'
                          ? held
                            ? 'On Hold'
                            : 'Connected'
                          : phase === 'ringing'
                            ? 'Ringing'
                            : 'Wrap-up'
                      : queuedPreview
                        ? `${phase === 'ringing' ? 'AMD' : 'Queued'}: ${(queuedPreview.name || queuedPreview.phone).split(' ')[0]}`
                      : phase === 'ringing'
                        ? 'AMD Screening'
                        : 'Auto-parked';
              return (
                <div
                  key={lineNum}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-mono ${
                    isPrimary && phase === 'live' && !held
                      ? 'bg-[#8BF000]/15 border-[#8BF000]/50 text-[#8BF000]'
                      : isPrimary && phase === 'live' && held
                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-500'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Radio
                    size={12}
                    className={isPrimary && isDialing && !held ? 'animate-pulse text-[#8BF000]' : ''}
                  />
                  <span className="font-bold">Line {lineNum}</span>
                  <span>·</span>
                  <span className="max-w-[130px] truncate">{statusLabel}</span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoAdvance}
                onChange={(e) => setAutoAdvance(e.target.checked)}
                className="accent-[#8BF000] rounded"
              />
              <span className="font-medium text-[var(--text-primary)]">Auto-advance queue</span>
            </label>

            <span className="inline-flex items-center gap-1.5">
              <Wifi
                size={14}
                className={voiceMode === 'twilio_live' ? 'text-[#8BF000]' : 'text-[var(--text-muted)]'}
              />
              {voiceMode === 'twilio_live' ? 'Twilio Live WebRTC' : 'Browser Softphone'}
            </span>

            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={14} className={enforceDnc ? 'text-[#8BF000]' : 'text-amber-500'} />
              {enforceDnc
                ? `DNC Guard (${dncPhones.size}) · ${callingWindow}`
                : `DNC Guard Off · ${callingWindow}`}
            </span>

            {lists.length === 0 && !loadingInit && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={seedingSample}
                  onClick={handleLoadSampleList}
                  className="btn-primary text-xs !py-1.5"
                >
                  {seedingSample ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                  Load sample list
                </button>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="btn-secondary text-xs !py-1.5"
                >
                  <FileSpreadsheet size={13} className="text-[#8BF000]" />
                  Import Excel / CSV
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4-column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="surface-panel px-5 py-4">
          <div className="text-xs text-[var(--text-secondary)]">Calls today</div>
          <div className="mt-1 font-display text-3xl font-extrabold text-[var(--text-primary)] tabular-nums">
            {todayStats.calls}
          </div>
        </div>
        <div className="surface-panel px-5 py-4">
          <div className="text-xs text-[var(--text-secondary)]">Connected</div>
          <div className="mt-1 font-display text-3xl font-extrabold text-[#8BF000] tabular-nums">
            {todayStats.connected}
          </div>
        </div>
        <div className="surface-panel px-5 py-4">
          <div className="text-xs text-[var(--text-secondary)]">{trade.appointmentLabel}s</div>
          <div className="mt-1 font-display text-3xl font-extrabold text-sky-400 tabular-nums">
            {todayStats.appointments}
          </div>
        </div>
        <div className="surface-panel px-5 py-4">
          <div className="text-xs text-[var(--text-secondary)]">Remaining in queue</div>
          <div className="mt-1 font-display text-3xl font-extrabold text-teal-400 tabular-nums">
            {queueRemaining}
          </div>
        </div>
      </div>

      {/* Main 12-column Dialer Grid */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left 8 columns: Countdown Banner, Live Dock, Disposition, Queue Manager, Qualification Script */}
        <div className="lg:col-span-8 space-y-5">
          {countdown !== null && (
            <div className="rounded-xl border border-[#8BF000]/45 bg-[#8BF000]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-[var(--text-primary)]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#8BF000] animate-pulse" />
                <span>
                  Dialing next contact in <span className="font-mono text-[#8BF000]">{countdown}</span>…
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCountdown(null);
                    countdownListRef.current = null;
                    if (profile) {
                      void upsertAgentPresence(profile, { status: 'available' }).catch(() => undefined);
                    }
                  }}
                  className="btn-secondary !py-1.5 !px-3 text-xs"
                >
                  <Pause size={13} />
                  Pause
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = countdownListRef.current || undefined;
                    countdownListRef.current = null;
                    setCountdown(null);
                    void dialNext(target);
                  }}
                  className="btn-primary !py-1.5 !px-3.5 text-xs"
                >
                  <Play size={13} />
                  Dial now
                </button>
              </div>
            </div>
          )}

          <LiveDock
            phase={phase}
            contact={session?.contact || null}
            listName={session?.list.name || activeList?.name || ''}
            callerId={callerId}
            seconds={seconds}
            muted={muted}
            held={held}
            onToggleMute={() =>
              setMuted((m) => {
                const next = !m;
                twilioVoiceClient.setMute(next);
                return next;
              })
            }
            onToggleHold={() => setHeld((h) => !h)}
            onSimulateAnswer={handleSimulateAnswer}
            onHangup={handleHangup}
            onDigit={(d) => {
              softphoneAudio.playDigit(d);
              twilioVoiceClient.sendDigits(d);
            }}
            onQuickNoAnswer={() => void handleQuickNoAnswer()}
            noAnswerBusy={noAnswerBusy}
          />

          {session && (
            <DispositionPanel
              callId={session.call.id}
              contactName={session.contact.name || session.contact.phone}
              value={dispo}
              onChange={setDispo}
              canSave={phase === 'wrapup' || phase === 'live'}
              saving={saving}
              qualified={isLeadQualified(checks)}
              onSave={(adv) => void handleSaveDisposition(adv)}
              onSkip={() => void handleSkip()}
            />
          )}

          {/* Live Call Queue Management Panel */}
          <section id="dialer-queue-panel" className="surface-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Call Queue
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Due callbacks are dialed first, followed by pending prospects. DNC numbers are skipped automatically.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activeList && (
                  <button
                    type="button"
                    disabled={requeueing || unansweredCount === 0}
                    onClick={() => void handleRequeueUnanswered()}
                    className="btn-secondary !py-1.5 !px-3 text-xs"
                  >
                    {requeueing ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <RotateCcw size={13} />
                    )}
                    Requeue ({unansweredCount})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="btn-secondary !py-1.5 !px-3 text-xs"
                >
                  <FileSpreadsheet size={13} className="text-[#8BF000]" />
                  Import Excel / CSV
                </button>
                {activeList && (
                  <button
                    type="button"
                    onClick={() => setShowAddForm((v) => !v)}
                    className="btn-primary !py-1.5 !px-3 text-xs"
                  >
                    {showAddForm ? <X size={13} /> : <UserPlus size={13} />}
                    {showAddForm ? 'Cancel' : 'Add to Queue'}
                  </button>
                )}
              </div>
            </div>

            {activeList && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                  {(
                    [
                      { key: 'up_next', label: `Up Next (${upNextContacts.length})` },
                      { key: 'callback', label: `Callbacks (${callbackContacts.length})` },
                      { key: 'in_progress', label: `Active (${inProgressContacts.length})` },
                      { key: 'completed', label: `Completed (${completedContacts.length})` },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setQueueTab(t.key)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        queueTab === t.key
                          ? 'bg-[#8BF000] text-[#070A05]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <div className="w-48">
                  <ProgressBar completed={activeList.completedCount} total={activeList.totalCount} />
                </div>
              </div>
            )}

            {/* Inline Quick-Add Contact Form */}
            {showAddForm && activeList && (
              <form
                onSubmit={(e) => void handleAddContactToQueue(e)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 space-y-3"
              >
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Quick-add contact to “{activeList.name}”
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={addName}
                    onChange={(e) => setAddName(e.target.value)}
                    placeholder="Homeowner / Contact name"
                    className="field-input text-xs"
                  />
                  <input
                    type="tel"
                    required
                    value={addPhone}
                    onChange={(e) => setAddPhone(e.target.value)}
                    placeholder="Phone number (e.g. +1 813-555-0192)"
                    className="field-input text-xs font-mono"
                  />
                  <input
                    type="email"
                    value={addEmail}
                    onChange={(e) => setAddEmail(e.target.value)}
                    placeholder="Email (optional)"
                    className="field-input text-xs"
                  />
                  <input
                    type="text"
                    value={addAddress}
                    onChange={(e) => setAddAddress(e.target.value)}
                    placeholder="Property address (optional)"
                    className="field-input text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="submit"
                    disabled={addingContact}
                    className="btn-primary !py-1.5 !px-3.5 text-xs"
                  >
                    {addingContact ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Plus size={13} />
                    )}
                    Save to Queue
                  </button>
                </div>
              </form>
            )}

            {/* Queue Rows */}
            {!activeList ? (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] py-8 text-center text-xs text-[var(--text-secondary)]">
                Select or create a dialing list to inspect and manage its call queue.
              </div>
            ) : loadingQueue ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-14 rounded-xl bg-[var(--bg-elevated)] animate-pulse" />
                ))}
              </div>
            ) : displayedQueue.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] py-8 text-center text-xs text-[var(--text-secondary)] flex flex-col items-center gap-2">
                <CheckCircle2 size={18} className="text-[#8BF000]" />
                <span>
                  {queueTab === 'up_next'
                    ? 'All caught up! Add a contact or requeue unanswered calls to keep dialing.'
                    : 'No contacts in this queue view right now.'}
                </span>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] overflow-hidden">
                {displayedQueue.slice(0, 30).map((c, index) => {
                  const dncBlocked = isPhoneDnc(c.phone);
                  const canDialNow =
                    (c.status === 'pending' || c.status === 'callback') &&
                    (phase === 'idle' || phase === 'done') &&
                    !(enforceDnc && dncBlocked);
                  return (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[var(--bg-card)] hover:bg-[var(--bg-elevated)]/60 transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {queueTab === 'up_next' && (
                            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                              #{index + 1}
                            </span>
                          )}
                          <span className="font-semibold text-sm text-[var(--text-primary)] truncate">
                            {c.name || 'Unnamed Homeowner'}
                          </span>
                          <ContactStatusText status={c.status} />
                          {dncBlocked && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500">
                              <ShieldAlert size={11} />
                              DNC
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--text-secondary)]">
                          <span className="font-mono tabular-nums">{c.phone}</span>
                          {c.address && <span className="truncate max-w-[240px]">{c.address}</span>}
                          {c.attempts > 0 && <span>{c.attempts} attempt{c.attempts === 1 ? '' : 's'}</span>}
                          {c.status === 'callback' && (
                            <span className="inline-flex items-center gap-1 text-amber-500 font-medium">
                              <Clock size={11} />
                              {formatShortCallback(c.callbackAt)}
                            </span>
                          )}
                        </div>
                        {c.notes && (
                          <div className="text-[11px] text-[var(--text-muted)] truncate max-w-lg">
                            {c.notes}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {c.status === 'completed' && <OutcomeText outcome={c.outcome} />}
                        {(c.status === 'pending' || c.status === 'callback') && (
                          <button
                            type="button"
                            disabled={!canDialNow || dialingContactId === c.id}
                            onClick={() => void handleDialSpecific(c)}
                            className="btn-secondary !py-1.5 !px-3 text-xs disabled:opacity-45"
                            title={
                              enforceDnc && dncBlocked
                                ? 'Suppressed by DNC Guard'
                                : phase !== 'idle' && phase !== 'done'
                                  ? 'Finish current call first'
                                  : 'Dial this contact immediately'
                            }
                          >
                            {dialingContactId === c.id ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <PhoneCall size={13} className="text-[#8BF000]" />
                            )}
                            Dial Now
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {displayedQueue.length > 30 && (
                  <div className="px-4 py-2 text-center text-[11px] text-[var(--text-secondary)] bg-[var(--bg-elevated)]">
                    Showing first 30 of {displayedQueue.length} contacts.{' '}
                    <Link to={`/lists/${activeList.id}`} className="text-[#8BF000] font-semibold hover:underline">
                      Open full list
                    </Link>
                  </div>
                )}
              </div>
            )}
          </section>

          <CallScript
            repName={profile?.name || 'Sam'}
            checks={checks}
            onChange={setChecks}
          />
        </div>

        {/* Right 4 columns: Live AI Coach, Talking Points, Satellite Property Map, Attachments */}
        <div className="lg:col-span-4 space-y-5">
          {/* Live AI Sales Coach & Objection Handler */}
          <section className="surface-panel p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-[#8BF000]" />
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  AI Call Coach &amp; Rebuttals
                </h3>
              </div>
              {coachResult && (
                <span className="inline-flex items-center gap-1 text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-[#8BF000]/15 text-[#8BF000]">
                  <Flame size={12} />
                  {coachResult.leadScore}/100 · {coachResult.temperature.toUpperCase()}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                'Need to talk to spouse',
                'Not interested right now',
                'Already have a quote',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={coachBusy}
                  onClick={() => {
                    setObjectionInput(preset);
                    void handleRunAiCoach(preset);
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[#8BF000] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                >
                  “{preset}”
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={objectionInput}
                onChange={(e) => setObjectionInput(e.target.value)}
                placeholder="Type homeowner objection..."
                className="field-input text-xs"
              />
              <button
                type="button"
                disabled={coachBusy}
                onClick={() => void handleRunAiCoach()}
                className="btn-primary !px-3.5 text-xs"
              >
                {coachBusy ? <Loader2 size={13} className="animate-spin" /> : 'Coach'}
              </button>
            </div>

            {coachResult && (
              <div
                id="dialer-ai-coach-result"
                className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3.5 space-y-2.5 text-xs"
              >
                <div>
                  <div className="font-bold text-[#8BF000] mb-0.5">Say verbatim:</div>
                  <p className="text-[var(--text-primary)] leading-relaxed">
                    “{coachResult.objectionRebuttal}”
                  </p>
                </div>
                {coachResult.summary && (
                  <div className="pt-2 border-t border-[var(--border-subtle)]">
                    <span className="font-semibold text-[var(--text-secondary)]">AI Summary: </span>
                    <span className="text-[var(--text-primary)]">{coachResult.summary}</span>
                  </div>
                )}
                {coachResult.nextAction && (
                  <div>
                    <span className="font-semibold text-[var(--text-secondary)]">Next step: </span>
                    <span className="text-[#8BF000] font-medium">{coachResult.nextAction}</span>
                  </div>
                )}
              </div>
            )}
          </section>

          <TalkingPoints
            contact={session?.contact || null}
            listName={session?.list.name || activeList?.name || ''}
            providerStyle={aiStyle}
          />

          <section className="surface-panel p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Property satellite view
            </h3>
            <MiniMap address={session?.contact.address} height="h-52" />
          </section>

          {session && (
            <section className="surface-panel p-5">
              <Attachments contactId={session.contact.id} />
            </section>
          )}
        </div>
      </div>

      <SpreadsheetImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        existingLists={lists}
        onImported={(result) => {
          if (result.createdList) {
            setLists((prev) => [result.createdList!, ...prev]);
          }
          handleSelectList(result.listId);
          setQueueTab('up_next');
          void Promise.all([loadWorkspaceData(result.listId), loadQueue(result.listId)]);
        }}
      />
    </div>
  );
}
