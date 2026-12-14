/**
 * The line under "Hi Sam," on the Advisor page. Built in (no AI call), and taken in turn by the visit counter, so a
 * line comes back only after every other one has shown. Calm and plain: no exclamation marks, no game talk.
 */

import { pickForVisit } from "./visit";

export const GREETINGS = [
  "what do you want to know?",
  "how can I help today?",
  "what's on your mind?",
  "what would you like to check?",
  "where should we start?",
  "what can I look up for you?",
  "what are you working on?",
  "what's coming up that you want to plan for?",
  "what would help most right now?",
  "what do you want to figure out?",
  "what question can I answer?",
  "anything you want to check before your next deadline?",
  "what should we look at?",
  "what do you need to know this week?",
  "what can I work out for you?",
  "is there a deadline you want to think through?",
  "what's the next thing you want sorted?",
  "how can I make this week easier?",
  "what would you like to plan?",
  "what do you want to know about your degree?",
  "which classes are you thinking about?",
  "what are you wondering about your requirements?",
  "is there a deadline or policy you want to check?",
  "thinking about next semester's classes?",
  "what do you want to sort out before registration?",
  "need to know what still counts toward your degree?",
  "what's the question today?",
  "what are you trying to decide?",
  "is there a course you want to talk through?",
  "what's worth a look today?",
  "anything you'd like a second opinion on?",
  "where do things stand that you want to check?",
  "what shall we work out?",
  "what's one thing I can help with?",
  "anything due soon you want to plan around?",
  "what can I help you think through?",
  "what would you like to know about your semester?",
  "ready when you are. What's the question?",
  "what do you want to get ahead of?",
  "what should we look into?",
] as const;

/** This visit's line. */
export function greetingFor(visit: number): string {
  return pickForVisit(GREETINGS, visit) ?? GREETINGS[0];
}

/** "Hi Sam, what do you want to know?" as a heading and its line; demo mode (no name) starts with the line. */
export function greetingParts(firstName: string | null, visit: number): { hello: string | null; line: string } {
  const line = greetingFor(visit);
  if (firstName) return { hello: `Hi ${firstName},`, line };
  return { hello: null, line: line.charAt(0).toUpperCase() + line.slice(1) };
}
