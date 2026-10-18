# Build the LCPM group-buying web platform

## Experience
Create a polished, desktop-first web app at `/` with a live commodity marketplace, Naira prices, group progress, savings, and clear paths to join or start a coalition. Adapt layouts cleanly for smaller screens without presenting the product as a mobile app. Add usable sign-in and account creation, coalition creation/joining, majority leader elections, contribution pledges, order coordination, and a member activity view.

## Data and safeguards
Use Lovable Cloud for persistent catalog, coalition, membership, election, order, and contribution records. Restrict member actions to signed-in users and enforce ownership/membership in database policies; keep any future app roles separate from profile data. Ship a small seeded catalog for a usable first screen. Payment checkout will be represented honestly as a coordination/pledge flow until payment-provider credentials and settlement requirements are supplied.

## Visual direction
Use a distinctive desktop marketplace layout with compact product imagery, strong price/savings comparison, visible coalition progress, and a restrained palette defined through semantic design tokens. Keep the same workflows accessible on smaller screens.

## Technical details
Keep the first screen at the existing TanStack Start `/` route. Use Lovable Cloud auth and RLS-protected tables, with the generated browser client and no privileged keys in browser code. Record the app's structural rules in the root `AGENTS.md`; test concrete LCPM majority-voting behavior and run the project's routing tests.
