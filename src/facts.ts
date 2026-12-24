import type { Trade } from './sim.ts';
// One is shown on each score screen, for the trade the player did best.
// Every line stands on a public source, listed in docs/FACTS.md.
export const FACTS: Record<Trade, string[]> = {
  crane: [
    'When a crane is lifting, only one person should give the signals. But anyone who sees danger can signal STOP.',
    'Learning to run a crane can take thousands of hours. In Nova Scotia, a licensed operator must supervise learners.',
    'A crane operator can refuse a load they think is not hooked up safely. Nova Scotia law says so.',
  ],
  pipe: [
    'Runny grout can make an empty liner float like a boat. Water inside helps hold it down.',
    'Water under pressure pushes hard on a bend in a pipe. Crews can pour concrete behind the bend to hold it.',
    'Temporary pumps can keep the sewage moving during a job like this. That way, people can still flush.',
    'Construction craft workers can lay pipe. The Nova Scotia apprenticeship is 3,600 hours. You are paid on the job.',
  ],
  electric: [
    'You lock a power switch off with your own padlock. In Nova Scotia, normally only you may take it off.',
    'At 16, you can be a paid electrician apprentice in Nova Scotia while in high school. You need a job first.',
    'Gas in a sewage well can explode. Electricians seal the wire tubes to keep gas out of the control box.',
  ],
};
