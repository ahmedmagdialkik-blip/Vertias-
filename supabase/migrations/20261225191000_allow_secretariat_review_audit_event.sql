-- Allow the explicit Secretary General review event in the application audit timeline.
ALTER TABLE public.application_decision_history
  DROP CONSTRAINT IF EXISTS application_decision_history_action_check;

ALTER TABLE public.application_decision_history
  ADD CONSTRAINT application_decision_history_action_check
  CHECK (action IN ('recommended', 'secretariat_reviewed', 'decided', 'reopened', 'overridden'));
