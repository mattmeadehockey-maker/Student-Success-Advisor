/**
 * The general study habits the Advisor's daily habit card draws on: built in (no AI call), each with a short title,
 * one line on why it helps, and where the idea comes from. Ids are stable: a saved habit is matched by id. Pure.
 */

export interface Habit {
  id: string;
  title: string;
  /** One line on why it helps. */
  why: string;
  /** Where the idea comes from ("Spacing · Cepeda et al., 2006"), or "Your scores" for a personal habit. */
  source: string;
}

export const HABIT_BANK: readonly Habit[] = [
  // Spacing and review
  {
    id: "space-it-out",
    title: "Spread study over several days",
    why: "The same hours split across days are remembered far longer than one long session.",
    source: "Spacing · Cepeda et al., 2006",
  },
  {
    id: "review-next-day",
    title: "Look over today's notes tomorrow",
    why: "A short review a day later catches what you're about to forget, when it's cheapest to relearn.",
    source: "Spacing · Cepeda et al., 2008",
  },
  {
    id: "successive-relearning",
    title: "Quiz yourself until you get it right, then again later",
    why: "Recalling something correctly in several separate sessions makes it stick for the exam and after.",
    source: "Successive relearning · Rawson & Dunlosky, 2011",
  },
  {
    id: "cumulative-review",
    title: "Mix older topics into this week's review",
    why: "Revisiting earlier material keeps it from fading before a cumulative final.",
    source: "Cumulative review · Lyle et al., 2020",
  },
  {
    id: "no-cramming",
    title: "Plan the last few days before an exam",
    why: "Cramming feels productive but most of it is gone within a week; spaced review lasts.",
    source: "Learning techniques · Dunlosky et al., 2013",
  },
  // Retrieval practice
  {
    id: "test-yourself",
    title: "Close the book and recall what you just read",
    why: "Pulling information out of memory strengthens it more than reading it again.",
    source: "Retrieval practice · Roediger & Karpicke, 2006",
  },
  {
    id: "practice-tests",
    title: "Take a practice test before the real one",
    why: "Practice testing is one of the two most effective study methods ever compared.",
    source: "Learning techniques · Dunlosky et al., 2013",
  },
  {
    id: "keep-testing-known",
    title: "Keep quizzing yourself on what you already know",
    why: "Dropping cards once you get them right costs you on the exam; keep recalling them.",
    source: "Retrieval · Karpicke & Roediger, 2008",
  },
  {
    id: "check-answers",
    title: "Check your answers after self-testing",
    why: "Testing with feedback fixes errors that testing alone can lock in.",
    source: "Feedback · Butler & Roediger, 2008",
  },
  {
    id: "blank-page",
    title: "Write everything you remember on a blank page",
    why: "Free recall beats rereading and even concept mapping for long-term learning.",
    source: "Retrieval · Karpicke & Blunt, 2011",
  },
  {
    id: "flashcards-big-stack",
    title: "Use one big flashcard stack, not many small ones",
    why: "A bigger stack spaces each card further apart, which helps memory.",
    source: "Flashcards · Kornell, 2009",
  },
  {
    id: "pretest",
    title: "Try the questions before you study the chapter",
    why: "Guessing first, even wrongly, makes the right answer easier to learn.",
    source: "Pretesting · Richland, Kornell & Kao, 2009",
  },
  {
    id: "generate-answers",
    title: "Answer the question before looking at the solution",
    why: "Producing an answer yourself is remembered better than reading one.",
    source: "Generation effect · Slamecka & Graf, 1978",
  },
  // Understanding
  {
    id: "ask-why",
    title: "Ask yourself why each fact is true",
    why: "Explaining why ties new facts to what you know, so they are easier to recall.",
    source: "Elaborative interrogation · Pressley et al., 1987",
  },
  {
    id: "self-explain",
    title: "Explain each step of a worked example to yourself",
    why: "Students who explain steps as they go solve new problems better.",
    source: "Self-explanation · Chi et al., 1989",
  },
  {
    id: "worked-examples",
    title: "Study a worked example before trying problems",
    why: "Seeing a full solution first lightens the load while a method is new.",
    source: "Worked examples · Sweller & Cooper, 1985",
  },
  {
    id: "mix-problem-types",
    title: "Mix different kinds of problems in one session",
    why: "Interleaving teaches you to pick the right method, which exams test.",
    source: "Interleaving · Rohrer & Taylor, 2007",
  },
  {
    id: "concrete-examples",
    title: "Find your own example for each idea",
    why: "A concrete example makes an abstract idea easier to understand and remember.",
    source: "Concrete examples · Weinstein et al., 2018",
  },
  {
    id: "draw-it",
    title: "Sketch a diagram of what you're learning",
    why: "Drawing a concept is remembered better than writing it out.",
    source: "Drawing effect · Wammes, Meade & Fernandes, 2016",
  },
  {
    id: "words-and-pictures",
    title: "Pair your notes with a picture or chart",
    why: "Words and visuals together give memory two ways in.",
    source: "Dual coding · Mayer, 2009",
  },
  {
    id: "teach-it",
    title: "Study as if you'll teach it to someone",
    why: "Expecting to teach makes you organise the material, and you recall more.",
    source: "Expecting to teach · Nestojko et al., 2014",
  },
  {
    id: "redo-mistakes",
    title: "Redo the problems you got wrong",
    why: "Correcting errors, especially confident ones, is a fast way to learn.",
    source: "Hypercorrection · Butterfield & Metcalfe, 2001",
  },
  {
    id: "read-feedback",
    title: "Read the feedback on graded work",
    why: "Feedback helps most when you use it on the next piece of work.",
    source: "Feedback · Hattie & Timperley, 2007",
  },
  {
    id: "rereading-trap",
    title: "Swap one reread for a self-quiz",
    why: "Rereading feels like learning but adds little; recall adds a lot.",
    source: "Rereading · Callender & McDaniel, 2009",
  },
  {
    id: "highlight-less",
    title: "Highlight less, summarise more",
    why: "Highlighting alone does little for learning; putting ideas in your own words does more.",
    source: "Learning techniques · Dunlosky et al., 2013",
  },
  {
    id: "match-the-exam",
    title: "Practise the way the exam will test you",
    why: "Memory works best when practice matches how you'll be asked.",
    source: "Transfer-appropriate processing · Morris et al., 1977",
  },
  {
    id: "judge-by-testing",
    title: "Judge what you know by testing, not by feel",
    why: "Familiar material feels learned even when you can't recall it.",
    source: "Illusions of competence · Koriat & Bjork, 2005",
  },
  // Planning and starting
  {
    id: "start-early",
    title: "Start each assignment the day it's posted",
    why: "Even 15 minutes on day one shrinks the job and shows what you'll need.",
    source: "Procrastination · Steel, 2007",
  },
  {
    id: "when-where",
    title: "Decide when and where you'll study",
    why: 'A plan like "after lunch, in the library" makes you far more likely to follow through.',
    source: "Implementation intentions · Gollwitzer, 1999",
  },
  {
    id: "own-deadlines",
    title: "Set your own deadline a few days early",
    why: "Self-set deadlines spread the work out and improve the result.",
    source: "Self-imposed deadlines · Ariely & Wertenbroch, 2002",
  },
  {
    id: "weekly-plan",
    title: "Plan your week every Sunday",
    why: "Students who plan their time get better grades, even counting how able they are.",
    source: "Time management · Britton & Tesser, 1991",
  },
  {
    id: "specific-goal",
    title: "Set one specific goal for each study session",
    why: 'Specific goals lead to more effort than "do my best".',
    source: "Goal setting · Locke & Latham, 2002",
  },
  {
    id: "obstacle-plan",
    title: "Name what could get in your way, and your answer to it",
    why: "Picturing the obstacle and planning for it helps students follow through.",
    source: "Mental contrasting · Duckworth et al., 2011",
  },
  {
    id: "small-first-step",
    title: "Break a big task into a first small step",
    why: "A clear first step makes it easier to start, which is the hardest part.",
    source: "Procrastination · Steel, 2007",
  },
  {
    id: "read-the-rubric",
    title: "Read the rubric before you start",
    why: "Knowing exactly how work is graded raises scores, most of all for those new to a subject.",
    source: "Transparent assignments · Winkelmes et al., 2016",
  },
  {
    id: "track-your-grades",
    title: "Check where each course stands once a week",
    why: "Keeping an eye on your own progress is a habit of strong self-directed learners.",
    source: "Self-regulated learning · Zimmerman, 2002",
  },
  // Focus
  {
    id: "phone-away",
    title: "Put your phone in another room while studying",
    why: "Just having a phone in sight lowers working memory, even when it's off.",
    source: "Brain drain · Ward et al., 2017",
  },
  {
    id: "no-social-media",
    title: "Keep social media closed while you study",
    why: "Students who check social media while studying earn lower grades.",
    source: "Multitasking · Junco, 2012",
  },
  {
    id: "one-thing",
    title: "Do one task at a time",
    why: "Switching between tasks costs time and accuracy on both.",
    source: "Task switching · Monsell, 2003",
  },
  {
    id: "quiet-for-reading",
    title: "Read without lyrics playing",
    why: "Music with words gets in the way of reading comprehension.",
    source: "Background music · Perham & Currie, 2014",
  },
  {
    id: "short-breaks",
    title: "Take a short break every hour",
    why: "A brief break restores focus that drifts during a long task.",
    source: "Brief diversions · Ariga & Lleras, 2011",
  },
  {
    id: "walk-outside",
    title: "Take a walk outside between study blocks",
    why: "Time in nature restores attention better than a city walk.",
    source: "Attention restoration · Berman et al., 2008",
  },
  {
    id: "lecture-questions",
    title: "Write one question during each lecture",
    why: "Minds wander more as a lecture goes on; a question keeps you with it.",
    source: "Mind-wandering · Risko et al., 2012",
  },
  // Sleep, body and calm
  {
    id: "sleep-before-exam",
    title: "Sleep a full night before an exam",
    why: "Staying up to study backfires: the next day goes worse, in class and on tests.",
    source: "Sleep · Gillen-O'Neel et al., 2013",
  },
  {
    id: "regular-sleep",
    title: "Go to bed at about the same time each night",
    why: "A regular sleep schedule goes with better grades, apart from how long you sleep.",
    source: "Sleep regularity · Phillips et al., 2017",
  },
  {
    id: "no-all-nighters",
    title: "Skip the all-nighter",
    why: "Students who pull all-nighters have lower GPAs.",
    source: "All-nighters · Thacher, 2008",
  },
  {
    id: "sleep-through-term",
    title: "Protect your sleep all term, not just exam week",
    why: "Sleep across the weeks before a test predicts scores better than the night before.",
    source: "Sleep and grades · Okano et al., 2019",
  },
  {
    id: "nap",
    title: "Take a short nap after a heavy study block",
    why: "A nap helps the brain consolidate what you just learned.",
    source: "Naps · Mednick et al., 2003",
  },
  {
    id: "move",
    title: "Get some exercise before studying",
    why: "A bout of exercise sharpens attention for the next while.",
    source: "Exercise · Hillman et al., 2009",
  },
  {
    id: "write-worries",
    title: "Write down your worries before an exam",
    why: "Ten minutes of writing about test worries frees working memory for the test.",
    source: "Expressive writing · Ramirez & Beilock, 2011",
  },
  {
    id: "nerves-help",
    title: "Treat exam nerves as energy",
    why: "Seeing a racing heart as your body gearing up, not falling apart, improves scores.",
    source: "Reappraisal · Jamieson et al., 2010",
  },
  {
    id: "values",
    title: "Write about what matters to you",
    why: "A short note on your values eases stress and helps some students' grades.",
    source: "Values affirmation · Miyake et al., 2010",
  },
  {
    id: "kind-to-yourself",
    title: "Be kind to yourself after a bad grade",
    why: "Self-compassion after a setback leads to more effort to improve, not less.",
    source: "Self-compassion · Breines & Chen, 2012",
  },
  {
    id: "can-improve",
    title: "Treat a hard course as a skill you can build",
    why: "Seeing ability as something that grows helps students keep going on hard work.",
    source: "Growth mindset · Yeager et al., 2019",
  },
  // People and class
  {
    id: "go-to-class",
    title: "Go to every class you can",
    why: "Attendance predicts grades better than most study habits.",
    source: "Attendance · Credé et al., 2010",
  },
  {
    id: "office-hours",
    title: "Bring one question to office hours",
    why: "Students who ask for help early do better than those who wait.",
    source: "Help-seeking · Karabenick & Knapp, 1991",
  },
  {
    id: "study-group",
    title: "Study with a small group once a week",
    why: "Small-group learning raises achievement and keeps students in hard courses.",
    source: "Small groups · Springer et al., 1999",
  },
  {
    id: "exam-wrapper",
    title: "After an exam, note what to change next time",
    why: "A short look back at how you prepared improves the next exam.",
    source: "Exam wrappers · Lovett, 2013",
  },
  {
    id: "pre-questions",
    title: "Read the end-of-chapter questions first",
    why: "Questions read beforehand point your attention to what matters.",
    source: "Pre-questions · Carpenter & Toftness, 2017",
  },
  {
    id: "vary-places",
    title: "Study the same topic in a couple of places",
    why: "Varying where you study can help you recall it in a new room, like the exam hall.",
    source: "Context variation · Smith et al., 1978",
  },
];

const BY_ID = new Map(HABIT_BANK.map((h) => [h.id, h]));

export function bankHabit(id: string): Habit | undefined {
  return BY_ID.get(id);
}
