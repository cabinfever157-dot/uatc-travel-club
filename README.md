This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
# Access travel search

The homepage embeds the Access Development Travel Client SDK. Session tokens are created by
`POST /.netlify/functions/travel-token`, so the long-lived Access API key remains server-side.

For local development, copy `.env.example` to `.env.local` and set `ACCESS_API_KEY`. Add the same
variables in Netlify for the deployed site. Access must whitelist every staging and production
domain before its iframe will render; the SDK intentionally does not load on `localhost`.

The current defaults use Access' staging authentication endpoint and staging SDK.

## UATC signup archive

Netlify Forms collects `uatc-membership` submissions. The `submission-created` function copies verified signups into the private `uatc-leads` store. Each line of `uatc-signups.txt` contains one JSON record with the submission ID, date, first name, last name, and email address.

Download the file in Netlify under **Data & storage → Blobs → uatc-leads**. Earlier submissions are available under **Forms → uatc-membership**. Manage email copies under **Forms → Submission notifications**.

## Member access

PropelAuth authenticates UATC at https://auth.uatcgo.com. Production signup requires first name, last name, email, password and agreement to the linked UATC terms and privacy policy. PropelAuth requires email confirmation before sign-in and includes names in the signed token. On the first verified visit the membership function creates the club profile, archives the lead and opens the member dashboard automatically. Earlier profiles retain their member IDs and consent receipts. Every completed account can explore club trips without individual staff approval. The Netlify membership function stores a profile and terms receipt in the private uatc-members store keyed by the verified PropelAuth user ID. It archives verified profiles directly and forwards the signup to the existing Netlify form for email notification. Browser flags and legacy lead submissions cannot authorize travel.

Booking defaults to review. Each private reviewer invitation binds once to an authenticated profile through an atomic Netlify Blobs claim. Only SHA-256 digests are in source control. Use separate invitations for the two Access reviewers and the internal demo. Removing an unused digest revokes that invitation. To revoke redeemed access, suspend the corresponding profile. Set UATC_REVIEWER_IDS to comma-separated UATC PropelAuth user UUIDs of individually authorized reviewers. Review sessions use Access staging. Once Access gives written approval, configure its production ACCESS_API_KEY, assigned UATC_ACCESS_CLIENT_ID, and UATC_ACCESS_RELEASE=approved. Grant individual access with UATC_APPROVED_MEMBER_IDS, or preapprove an invited member before signup with UATC_APPROVED_EMAILS (verified addresses only). Set UATC_ENROLLMENT=open only if Access confirms all verified club members qualify. Redeploy after changing Netlify function variables. Keep two separately controlled reviewer logins active and give the reviewers their own activation links.
