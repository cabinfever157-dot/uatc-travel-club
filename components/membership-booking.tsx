"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuthInfo } from "@propelauth/react";
import { TravelStripe } from "@/components/brand";
import { TravelSearch } from "@/components/travel-search";
import { AUTH_URL, AccountLink } from "@/components/club-auth";

type Membership = { state: "active" | "club" | "profile" | "suspended"; live: boolean; inviteAccepted?: boolean; policyVersion: string };
const offset = "scroll-mt-[156px] md:scroll-mt-[172px]";
const button = "mt-5 inline-block rounded-sm bg-red px-5 py-3 font-display uppercase tracking-wider text-white hover:bg-red-2";
const input = "mt-1 block w-full rounded-sm border border-ink/30 px-3 py-2.5 focus:outline-red";

async function membership(token: string, body?: object, signal?: AbortSignal): Promise<Membership> {
  const response = await fetch("/.netlify/functions/membership", {
    method: body ? "POST" : "GET", cache: "no-store", signal,
    headers: { Authorization: "Bearer " + token, ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify(body)
  });
  if (!response.ok) throw new Error(response.status === 401 ? "Your session expired. Please sign in again." : "We couldn’t load your membership. Please try again.");
  return response.json();
}

const inviteKey = "uatc-review-invite";
function readInvite() {
  const fromLink = /^#join-club\?invite=([a-zA-Z0-9_-]{43})$/.exec(window.location.hash)?.[1];
  if (fromLink) {
    try { localStorage.setItem(inviteKey, JSON.stringify({ token: fromLink, expires: Date.now() + 86400000 })); history.replaceState(null, "", "#join-club"); } catch {}
    document.getElementById("join-club")?.scrollIntoView({ block: "start" });
    return fromLink;
  }
  try {
    const saved = JSON.parse(localStorage.getItem(inviteKey) || "null");
    if (saved?.expires > Date.now()) return saved.token;
    return sessionStorage.getItem(inviteKey);
  } catch { return null; }
}
function finishInvite(data: Membership) {
  if (typeof data.inviteAccepted !== "boolean") return "";
  try { localStorage.removeItem(inviteKey); sessionStorage.removeItem(inviteKey); } catch {}
  return data.inviteAccepted ? "" : "This review invitation has already been used or is invalid.";
}

export function MembershipBooking() {
  const auth = useAuthInfo();
  return <MembershipPanel key={auth.user?.userId || "guest"} token={auth.accessToken || ""} email={auth.user?.email || ""} firstName={auth.user?.firstName || ""} lastName={auth.user?.lastName || ""} />;
}

function MembershipPanel({ token, email, firstName, lastName }: { token: string; email: string; firstName: string; lastName: string }) {
  const [member, setMember] = useState<Membership | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const board = useRef<HTMLDivElement>(null);
  const focusBoard = useRef(false);
  useEffect(() => {
    const invite = readInvite();
    if (!token) return;
    const controller = new AbortController();
    membership(token, invite ? { invite } : undefined, controller.signal).then(data => {
      if (!controller.signal.aborted) { setMember(data); setError(finishInvite(data)); }
    }).catch(err => { if (!controller.signal.aborted) { setMember(null); setError(err.message); } });
    return () => controller.abort();
  }, [token, attempt]);

  useEffect(() => {
    if ((member?.state !== "active" && member?.state !== "club") || !(focusBoard.current || window.location.hash === "#join-club")) return;
    focusBoard.current = false;
    board.current?.focus({ preventScroll: true });
    board.current?.scrollIntoView({ block: "start" });
    history.replaceState(null, "", "#travel");
  }, [member?.state]);

  async function complete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !member) return;
    setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    try {
      focusBoard.current = true;
      const result = await membership(token, { firstName: form.get("firstName"), lastName: form.get("lastName"), acceptedVersion: form.get("terms"), invite: readInvite() });
      setMember(result); setError(finishInvite(result));
    } catch (err) { setError(err instanceof Error ? err.message : "Please try again."); }
    finally { setBusy(false); }
  }

  return <div id="travel" className={offset}>
    {token && (member?.state === "active" || member?.state === "club") ?
      <div id="join-club" tabIndex={-1} ref={board} className={offset + " outline-none"} aria-label="Member dashboard">
        {member.state === "active" ? <>
          {!member.live && <p role="status" className="bg-cream px-5 py-3 text-center text-ink">Reviewer preview · Test reservations only.</p>}
          <TravelSearch accessToken={token} live={member.live} />
        </> : <section className="mx-auto max-w-[1200px] bg-cream px-6 py-12 text-ink" aria-labelledby="dashboard-heading">
          <h2 id="dashboard-heading" className="font-display text-4xl uppercase">Your member dashboard</h2>
          <p className="mt-3">Your membership is active. Explore alumni adventures and game weekends.</p>
          <div className="mb-6 flex flex-wrap gap-x-6"><a className={button} href="#adventures">Explore alumni trips</a>
            <a className={button} href="#follow">Follow your team</a></div>
          <h3 className="font-display text-2xl uppercase">Member booking</h3>
          <p>{member.live ? "Booking is available to members who qualify for the travel benefit." : "Travel booking will open here when the club launches its booking service."}</p>
          <AccountLink className="mt-6 text-sm font-bold underline"/>
        </section>}
        {error && <p role="alert" className="p-4 text-center">{error}</p>}
      </div> :
      <section className="bg-cream px-4 py-16 text-ink sm:px-6 md:py-24 lg:px-8" aria-labelledby="travel-title">
        <div className="mx-auto grid max-w-[1200px] items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <div><TravelStripe a="#0a0a0a" b="#c8102e" className="mb-5 h-[3px] w-16"/>
            <h2 id="travel-title" className="font-display text-[clamp(2.75rem,5.6vw,5rem)] uppercase leading-none">See how much <span className="text-red">you can save.</span></h2>
            <p className="mt-5 max-w-lg leading-relaxed">Join the club to explore alumni trips and game weekends.</p>
            <a href="#join-club" className={button}>See member rates</a>
          </div>
          <div id="join-club" className={offset + " border border-ink/15 bg-white shadow-lg"}>
            <TravelStripe a="#c8102e" b="#0a0a0a" className="h-2.5 w-full"/>
            <div className="p-6 sm:p-8">
              <h3 className="font-display text-3xl uppercase">Join the Club</h3>
              {!token ?
                <><p className="mt-3">Create your free account and verify your email to open your member dashboard.</p>
                  <p className="mt-2 text-sm">Read our <a href="/terms/" className="underline">Terms of Use</a> and <a href="/privacy/" className="underline">Privacy Policy</a>.</p>
                  <a href={AUTH_URL + "/signup"} className={button}>Create my account</a>
                  <p className="mt-4 text-sm">Already a member? <AccountLink className="font-bold underline"/></p></> :
                member?.state === "profile" ?
                  <form onSubmit={complete} className="mt-5 grid gap-4">
                    <p className="text-sm">Complete your membership for {email}.</p>
                    <label>First name<input required className={input} name="firstName" defaultValue={firstName} maxLength={100} autoComplete="given-name"/></label>
                    <label>Last name<input required className={input} name="lastName" defaultValue={lastName} maxLength={100} autoComplete="family-name"/></label>
                    <label className="text-sm"><input type="checkbox" name="terms" required value={member.policyVersion}/> I accept the <a className="underline" href="/terms/" target="_blank" rel="noreferrer">Terms of Use</a> and have read the <a className="underline" href="/privacy/" target="_blank" rel="noreferrer">Privacy Policy</a>.</label>
                    <button className={button} disabled={busy}>{busy ? "Saving…" : "Complete membership"}</button>
                  </form> :
                  member?.state === "suspended" ? <p className="mt-3">Booking access is paused. Contact the club if you need help.</p> :
                  !error && <p role="status">Loading membership…</p>}
              {error && <p role="alert" className="mt-4">{error} <button type="button" className="underline" onClick={() => setAttempt(a => a + 1)}>Retry</button></p>}
              {token && <AccountLink className="mt-4 text-sm font-bold underline"/>}
            </div>
          </div>
        </div>
      </section>}
  </div>;
}
