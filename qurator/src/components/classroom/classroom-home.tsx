'use client';

import { PremiumUpsell } from '@/components/premium-upsell';
import { useAuth } from '@/lib/auth';
import type { Classroom } from '@/lib/classroom';
import * as api from '@/lib/classroom-api';
import { ArrowRight, GraduationCap, Loader2, Lock, Plus, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  ErrorBanner,
  Field,
  GhostButton,
  hex,
  inputClass,
  Loading,
  Modal,
  PrimaryButton,
  SegmentedTabs,
  SignInGate,
} from './ui';

export function ClassroomHome() {
  const { user, loading: authLoading, hasBillingPremium: isPremium } = useAuth();
  const router = useRouter();
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<'teaching' | 'enrolled'>('teaching');
  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [showUpsell, setShowUpsell] = useState(false);

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      setClassrooms(await api.fetchClassrooms());
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load classrooms. Check your connection.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    const initial = window.setTimeout(() => { void refresh(); }, 0);
    const timer = window.setInterval(() => { void refresh(true); }, 20_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [authLoading, refresh, user]);

  if (authLoading) return <Loading />;
  if (!user) return <SignInGate />;

  const teaching = classrooms.filter((item) => item.role === 'teacher');
  const enrolled = classrooms.filter((item) => item.role !== 'teacher');
  const visible = section === 'teaching' ? teaching : enrolled;

  const premiumAction = (action: () => void) => () => (isPremium ? action() : setShowUpsell(true));
  const openCreate = premiumAction(() => setShowCreate(true));
  const openJoin = premiumAction(() => setShowJoin(true));

  return (
    <div className="max-w-3xl mx-auto px-6 py-12 space-y-5">
      <div>
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#BFFF80]/35 to-[#2196F3]/35 flex items-center justify-center">
            <GraduationCap className="w-6 h-6 text-[#BFFF80]" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">Quobby Premium</p>
            <h1 className="text-3xl font-bold text-foreground">The Classroom</h1>
          </div>
        </div>
        <p className="text-sm text-foreground-muted mt-3">Teach, assign and track progress together. Synced with the Quobby app.</p>
        <div className="grid grid-cols-2 gap-3 mt-5">
          <PrimaryButton onClick={openCreate}>
            {isPremium ? <Plus className="w-4 h-4" /> : <Lock className="w-4 h-4" />} Create classroom
          </PrimaryButton>
          <GhostButton onClick={openJoin}>
            {isPremium ? <ArrowRight className="w-4 h-4" /> : <Lock className="w-4 h-4" />} Join with code
          </GhostButton>
        </div>
        {!isPremium && (
          <p className="text-xs text-foreground-muted mt-2">
            Creating or joining a classroom requires Premium. Live quizzes in Group Study are free.
          </p>
        )}
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <SegmentedTabs
        tabs={[
          { value: 'teaching', label: `Teaching (${teaching.length})` },
          { value: 'enrolled', label: `Enrolled (${enrolled.length})` },
        ]}
        value={section}
        onChange={setSection}
      />

      {loading && classrooms.length === 0 ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-accent" /></div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl bg-card border border-border p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-accent/15 flex items-center justify-center mx-auto">
            <GraduationCap className="w-7 h-7 text-accent" />
          </div>
          <h2 className="mt-4 font-semibold text-foreground">
            {section === 'teaching' ? 'No classrooms yet' : "You haven't joined a classroom"}
          </h2>
          <p className="text-sm text-foreground-muted mt-1.5">
            {section === 'teaching'
              ? 'Create a classroom to publish decks and assign quizzes.'
              : 'Ask your teacher for a join code, or accept their invite.'}
          </p>
          <PrimaryButton className="mt-4" onClick={section === 'teaching' ? openCreate : openJoin}>
            {section === 'teaching' ? 'Create classroom' : 'Join with code'}
          </PrimaryButton>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((classroom) => (
            <ClassroomRow
              key={classroom.id}
              classroom={classroom}
              onOpen={() => {
                if (classroom.role === 'teacher' || isPremium) router.push(`/classroom/${classroom.id}`);
                else setShowUpsell(true);
              }}
            />
          ))}
        </div>
      )}

      {showCreate && (
        <CreateClassroomModal
          onClose={() => setShowCreate(false)}
          onCreated={(created) => {
            setShowCreate(false);
            router.push(`/classroom/${created.id}`);
          }}
        />
      )}
      {showJoin && (
        <JoinClassroomModal
          onClose={() => setShowJoin(false)}
          onJoined={(joined) => {
            setShowJoin(false);
            router.push(`/classroom/${joined.id}`);
          }}
        />
      )}
      {showUpsell && <PremiumUpsell onClose={() => setShowUpsell(false)} feature="The Classroom" />}
    </div>
  );
}

function ClassroomRow({ classroom, onOpen }: { classroom: Classroom; onOpen: () => void }) {
  const accent = hex(classroom.colorHex);
  return (
    <button
      onClick={onOpen}
      className="w-full flex items-center gap-4 rounded-2xl bg-card border p-4 text-left hover:bg-card-hover transition-colors"
      style={{ borderColor: `${accent}40` }}
    >
      <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0" style={{ background: `${accent}33` }}>
        <GraduationCap className="w-6 h-6" style={{ color: accent }} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-foreground truncate">{classroom.name}</p>
        {classroom.description && <p className="text-xs text-foreground-muted truncate">{classroom.description}</p>}
        <div className="flex items-center gap-3 mt-1 text-[11px] text-foreground-muted">
          <span className="inline-flex items-center gap-1"><Users className="w-3.5 h-3.5" /> {classroom.memberCount} members</span>
          {classroom.role === 'teacher' && classroom.joinCode && (
            <span className="font-semibold text-accent">Code: {classroom.joinCode}</span>
          )}
        </div>
      </div>
      <ArrowRight className="w-4 h-4 text-foreground-muted shrink-0" />
    </button>
  );
}

function CreateClassroomModal({ onClose, onCreated }: { onClose: () => void; onCreated: (classroom: Classroom) => void }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!name.trim()) {
      setError('Enter a classroom name');
      return;
    }
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      onCreated(await api.createClassroom(name.trim(), description.trim()));
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create the classroom.');
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Create classroom"
      onClose={() => { if (!busy) onClose(); }}
      footer={
        <>
          <GhostButton onClick={onClose} disabled={busy}>Cancel</GhostButton>
          <PrimaryButton onClick={() => void submit()} disabled={busy || !name.trim()}>
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Create
          </PrimaryButton>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Classroom name">
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={inputClass} />
        </Field>
        <Field label="Description (optional)">
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={300} className={inputClass} />
        </Field>
        {error && <ErrorBanner message={error} />}
      </div>
    </Modal>
  );
}

function JoinClassroomModal({ onClose, onJoined }: { onClose: () => void; onJoined: (classroom: Classroom) => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (busy || code.trim().length < 4) return;
    setBusy(true);
    setError(null);
    try {
      onJoined(await api.joinClassroom(code));
    } catch (joinError) {
      setError(joinError instanceof Error ? joinError.message : 'Invalid classroom code');
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Join a classroom"
      onClose={() => { if (!busy) onClose(); }}
      footer={
        <>
          <GhostButton onClick={onClose} disabled={busy}>Cancel</GhostButton>
          <PrimaryButton onClick={() => void submit()} disabled={busy || code.trim().length < 4}>
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Join
          </PrimaryButton>
        </>
      }
    >
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }} className="space-y-3">
        <Field label="Join code">
          <input
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
            className={`${inputClass} tracking-[0.3em] font-mono uppercase`}
            placeholder="ABC123"
          />
        </Field>
        {error && <ErrorBanner message={error} />}
      </form>
    </Modal>
  );
}
