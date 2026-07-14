# RouteFlow System Design

RouteFlow is a React client, Express API, and PostgreSQL system built around a deliberately small set of operational entities: users, agents, zones, postal-prefix areas, rate cards, orders, immutable status history, assignment events, reschedule requests, and notification attempts. API authentication uses signed JWTs; route guards enforce customer, agent, and administrator permissions. The frontend never calculates a final price or trusts client-side state.

## Rate calculation engine

`pricing.service.ts` is the only service used for both a quote preview and confirmed order creation. This prevents the classic quote-versus-checkout drift. Given the two addresses, dimensions, actual weight, order type, and payment type, it resolves the zones and reads the active, effective rate card for the exact pickup-zone → drop-zone direction and B2B/B2C class. Intra-zone cards are simply cards with the same zone at both ends; inter-zone cards are separate directional records. Weight bands are modelled by minimum and optional maximum kilograms. Administrators can change all of these records without a deployment.

Volumetric weight is `length × breadth × height ÷ 5000`. The engine rounds weight to three decimal places and uses the higher of actual and volumetric weight. The total is `baseCharge + (chargeableWeight × perKgCharge) + COD surcharge`, rounded to two decimal places. COD is applied only to COD orders. The selected rate card and full charge breakdown are copied into `quoteSnapshot` at order confirmation, preserving commercial evidence even if a rate card changes later.

## Zone detection

Each area maps a postal-code prefix to one active zone. A PIN first has whitespace removed and is compared with all active prefixes; the longest matching prefix wins. This lets an operator model broad districts (for example `4000`) and override a subset with a more-specific prefix. A zone also stores an optional centroid. That centroid becomes a graceful fallback when an agent has not recently shared GPS coordinates. This approach is deterministic, easy for administrators to audit, and can later be supplemented by a geocoding service without changing the pricing contract.

## Assignment and availability

An agent has an explicit availability state, pickup-zone coverage, last-known coordinates, and maximum active-order capacity. Auto-assignment selects available agents whose coverage includes the pickup zone and whose active delivery count is below capacity. It scores candidates by Haversine distance to the pickup-zone centroid, then adds a workload penalty and a stale-location penalty. The lowest score wins. If no agent is eligible, the order remains created so an administrator can intervene; no fake assignment is made. Every manual, automatic, and re-assignment writes an `AssignmentEvent` with method, score, and reason. Reaching capacity marks the agent busy; closing an order refreshes their availability.

## Delivery lifecycle and failed attempts

Normal transitions are Created → Assigned → Picked Up → In Transit → Out for Delivery → Delivered, with Failed available from Out for Delivery. The API rejects invalid transitions unless an admin explicitly uses the audited override flag. Every status write occurs in the same database transaction as a new `StatusHistory` row. There is intentionally no API to edit or delete history. A database role restricted to INSERT/SELECT on this table is recommended in production for defence in depth.

When an agent reports Failed, they provide a reason, the customer receives email/SMS notification records, and agent capacity is released. The customer can request a future reschedule date. RouteFlow stores a `RescheduleRequest`, increments the attempt number, records Rescheduled in the timeline, and runs re-assignment again. Both the reschedule and newly assigned state appear as discrete immutable events, so support teams can reconstruct the exact journey.

## Notifications and reliability

Notification rows are created before calling Resend (email) or Twilio (SMS). A provider timeout changes only that notification row to Failed; it never rolls back a delivery event. Missing free-tier provider keys yield auditable Skipped rows, which keeps local development and demonstrations usable. A production worker can retry queued or failed records safely by notification ID.
