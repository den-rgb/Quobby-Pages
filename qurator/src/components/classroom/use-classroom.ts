'use client';

import * as api from '@/lib/classroom-api';
import type {
  Classroom,
  ClassroomAssignment,
  ClassroomCardResponse,
  ClassroomDeck,
  ClassroomMathsSubmission,
  ClassroomMember,
  ClassroomResult,
  ClassroomStudySession,
} from '@/lib/classroom';
import { useCallback, useEffect, useRef, useState } from 'react';

export interface ClassroomState {
  classroom: Classroom | null;
  members: ClassroomMember[];
  decks: ClassroomDeck[];
  assignments: ClassroomAssignment[];
  results: ClassroomResult[];
  mathsSubmissions: ClassroomMathsSubmission[];
  studySessions: ClassroomStudySession[];
  cardResponses: ClassroomCardResponse[];
}

const EMPTY: ClassroomState = {
  classroom: null,
  members: [],
  decks: [],
  assignments: [],
  results: [],
  mathsSubmissions: [],
  studySessions: [],
  cardResponses: [],
};

/**
 * Loads one classroom the same way ClassroomManager.loadClassroom does on
 * mobile. With `poll`, the roster refreshes every 15s and everything else
 * once a minute, matching the app.
 */
export function useClassroom(classroomId: string, { enabled = true, poll = false } = {}) {
  const [state, setState] = useState<ClassroomState>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stateRef = useRef(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const classrooms = await api.fetchClassrooms();
      const classroom = classrooms.find((item) => item.id === classroomId) ?? null;
      const [members, decks, rawAssignments, results, sessions, responses, maths] = await Promise.all([
        api.fetchMembers(classroomId),
        api.fetchDecks(classroomId),
        api.fetchAssignments(classroomId),
        api.fetchResults(classroomId),
        api.fetchStudySessions(classroomId),
        api.fetchCardResponses(classroomId),
        api.fetchMathsSubmissions(classroomId),
      ]);

      let assignments: ClassroomAssignment[] | null = null;
      if (rawAssignments) {
        const knownDecks = decks ?? stateRef.current.decks;
        assignments = rawAssignments.map((assignment) => ({
          ...assignment,
          deckName: knownDecks.find((deck) => deck.id === assignment.deckId)?.name ?? '',
        }));
        // Teachers need answer keys for grading and editing; members never get them.
        if (classroom?.role === 'teacher') {
          const keys = await api.fetchQuestionKeys(classroomId);
          if (keys) {
            assignments = assignments.map((assignment) =>
              keys.has(assignment.id) ? { ...assignment, questionsData: keys.get(assignment.id) } : assignment,
            );
          }
        }
      }

      setState((current) => ({
        classroom: classroom ?? current.classroom,
        members: members ?? current.members,
        decks: decks ?? current.decks,
        assignments: assignments ?? current.assignments,
        results: results ?? current.results,
        mathsSubmissions: maths ?? current.mathsSubmissions,
        studySessions: sessions ?? current.studySessions,
        cardResponses: responses ?? current.cardResponses,
      }));
      if (!classroom && !stateRef.current.classroom) setError('This classroom is no longer available.');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load this classroom.');
    } finally {
      setLoaded(true);
      if (!silent) setLoading(false);
    }
  }, [classroomId]);

  const refreshMembers = useCallback(async () => {
    const members = await api.fetchMembers(classroomId).catch(() => null);
    if (members) setState((current) => ({ ...current, members }));
  }, [classroomId]);

  useEffect(() => {
    if (!enabled) return;
    const initial = window.setTimeout(() => { void load(); }, 0);
    let ticks = 0;
    const timer = poll
      ? window.setInterval(() => {
        ticks += 1;
        // Roster updates quickly; assignments/results refresh once a minute.
        void refreshMembers();
        if (ticks % 4 === 0) void load(true);
      }, 15_000)
      : null;
    return () => {
      window.clearTimeout(initial);
      if (timer !== null) window.clearInterval(timer);
    };
  }, [enabled, load, poll, refreshMembers]);

  return { ...state, setState, loading, loaded, error, setError, reload: load };
}
