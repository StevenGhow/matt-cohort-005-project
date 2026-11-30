# Cadence

An online course platform where learners buy courses and work through their lessons.

## Language

### Buying and refunding

**Purchase**:
A learner paying for one course. It records the amount they actually paid.
_Avoid_: Order, transaction

**Refund**:
A learner asking for the money from a Purchase back. If it is approved, they get back exactly the amount paid on that Purchase, never the course's current list price.
_Avoid_: Cancellation, Cancel my purchase, Reversal, Chargeback, Cancel course, Refund request

**Refund status**:
A Refund is always in one of three states: Requested (waiting for a decision), Approved, or Declined. A declined Refund is still a Refund. Once a Refund is Approved, its Purchase no longer gives the learner access to the course.

**Refund eligibility**:
Whether a Purchase can have a Refund right now. All of these must hold: the learner is still inside the Refund window, has watched less than 2 hours of the course's video, has completed less than half of its lessons, the Purchase is not a team seat someone has claimed, and the Purchase has no Approved Refund yet. A Declined Refund does not block a new one inside the Refund window. Eligibility is always judged for one Purchase, never for a course as a whole.
_Avoid_: Cancellation offer

**Refund window**:
The 14 calendar days after a Purchase. The 14th day counts in full, whatever time of day the Purchase was made.
_Avoid_: Cancel window

**Chargeback**:
Not modeled. In payments, a chargeback is a dispute the cardholder raises through their bank. Cadence has no such flow, so the word is never used for a Refund.
