"use client";

import { useRef, useState, useTransition } from "react";
import { startNewChat } from "../actions";
import type { ChatMessage } from "../data/messages";
import type { ComposerHandle } from "./composer";

export interface ShownMessage extends ChatMessage {
  error?: boolean;
}

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random());

/**
 * The conversation's state and its actions, shared by the Advisor page and the pop-up: send a question and stream the
 * answer in, stop it, or start over. `onSent` runs once the new question is on screen (to scroll to it).
 */
export function useChat({
  initial,
  semesterId,
  courseId,
  keySet,
  onSent,
}: {
  initial: ChatMessage[];
  semesterId?: string;
  courseId?: string;
  keySet: boolean;
  onSent?: () => void;
}) {
  const [messages, setMessages] = useState<ShownMessage[]>(initial);
  const [draft, setDraft] = useState("");
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const [clearing, startClearing] = useTransition();
  const stopRef = useRef<AbortController | null>(null);
  const composerRef = useRef<ComposerHandle>(null);
  const streaming = streamingId !== null;

  async function ask(text: string) {
    const question = text.trim();
    if (!question || streaming || !keySet) return;
    const userMsg: ShownMessage = { id: newId(), role: "user", content: question };
    const answerId = newId();
    setMessages((m) => [...m.filter((x) => !x.error), userMsg, { id: answerId, role: "assistant", content: "" }]);
    setDraft("");
    setStreamingId(answerId);
    requestAnimationFrame(() => onSent?.());

    const controller = new AbortController();
    stopRef.current = controller;
    const update = (content: string, error = false) =>
      setMessages((m) => m.map((x) => (x.id === answerId ? { ...x, content, error } : x)));

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question, semesterId, courseId }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        // The question wasn't saved; put it back in the box to send again.
        setMessages((m) => m.filter((x) => x.id !== userMsg.id));
        setDraft(question);
        update(data?.error ?? "Something went wrong. Try again.", true);
        return;
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let answer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        answer += value;
        update(answer);
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        update("Couldn't reach the server. Check your connection and try again.", true);
    } finally {
      // A stopped answer with no text at all leaves nothing behind.
      setMessages((m) => m.filter((x) => !(x.id === answerId && !x.content)));
      setStreamingId(null);
      stopRef.current = null;
      composerRef.current?.focus();
    }
  }

  const stop = () => stopRef.current?.abort();

  const newChat = () => {
    stop();
    startClearing(async () => {
      await startNewChat();
      setMessages([]);
      setDraft("");
      composerRef.current?.focus();
    });
  };

  return {
    messages,
    setMessages,
    draft,
    setDraft,
    streamingId,
    streaming,
    clearing,
    composerRef,
    ask,
    stop,
    newChat,
  };
}
