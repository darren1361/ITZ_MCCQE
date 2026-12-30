export interface ChecklistItem {
  id: string;
  phase: string;
  title: string;
  detail: string;
}

export const MCCQE_CHECKLIST: ChecklistItem[] = [
  {
    id: 'setup-schedule',
    phase: 'Phase 1 · Foundation',
    title: 'Confirm MCCQE Part I exam date & daily block target',
    detail: 'Set your target exam date and configure daily review blocks and spaced-repetition flashcards.',
  },
  {
    id: 'setup-si-labs',
    phase: 'Phase 1 · Foundation',
    title: 'Switch mental lab anchors to Canadian SI units',
    detail: 'Review mmol/L, µmol/L, g/L, and ×10⁹/L reference ranges in the SI Lab Reference Drawer.',
  },
  {
    id: 'qbank-amboss-core',
    phase: 'Phase 2 · Core QBank Pass',
    title: 'Complete AMBOSS MCCQE Part I & Study Plan blocks',
    detail: 'Log error tags (K/M/S/T/N) and rule notes for every missed or guessed question.',
  },
  {
    id: 'qbank-aceqbank',
    phase: 'Phase 2 · Core QBank Pass',
    title: 'Complete AceQBank 2026 high-yield systems',
    detail: 'Prioritize Internal Medicine, OB/GYN, Pediatrics, Psychiatry, Surgery, and Family Medicine.',
  },
  {
    id: 'qbank-cqb',
    phase: 'Phase 2 · Core QBank Pass',
    title: 'Complete CanadaQBank MCCQE I 2026 pass',
    detail: 'Reinforce Canadian screening intervals, management algorithms, and public health concepts.',
  },
  {
    id: 'ca-guidelines',
    phase: 'Phase 3 · Canadian Guidelines & Ethics',
    title: 'Review CTFPHC, SOGC, CPS, and Health Canada guidelines',
    detail: 'Focus on cancer screening, prenatal care, pediatric milestones/immunizations, and chronic disease.',
  },
  {
    id: 'ca-cleo',
    phase: 'Phase 3 · Canadian Guidelines & Ethics',
    title: 'Review CanMEDS & CLEO (ethics, consent, law, confidentiality)',
    detail: 'Practice capacity assessment, substitute decision-makers, mature minor rule, and mandatory reporting.',
  },
  {
    id: 'mcc-324b',
    phase: 'Phase 4 · Official MCC Practice Exams',
    title: 'Take MCC MCQ 324B (2025) under timed conditions',
    detail: 'Record your score and review every incorrect or flagged item carefully.',
  },
  {
    id: 'mcc-424b',
    phase: 'Phase 4 · Official MCC Practice Exams',
    title: 'Take MCC MCQ 424B (2025) under timed conditions',
    detail: 'Track trends across systems and convert weak rules into SRS flashcards.',
  },
  {
    id: 'mcc-425a',
    phase: 'Phase 4 · Official MCC Practice Exams',
    title: 'Take MCC MCQ 425A (2025) under timed conditions',
    detail: 'Simulate full exam pacing and review time-management mistakes.',
  },
  {
    id: 'mcc-425c',
    phase: 'Phase 4 · Official MCC Practice Exams',
    title: 'Take MCC MCQ 425C (2026) as final readiness check',
    detail: 'Use your score report to focus the final 7–10 days of targeted review.',
  },
  {
    id: 'final-mistakes',
    phase: 'Phase 5 · Final Review & Exam Logistics',
    title: 'Clear flagged/missed mistake log and due flashcards',
    detail: 'Focus on K/M error tags and verify exam booking, ID, and Prometric/remote test-day setup.',
  },
];
