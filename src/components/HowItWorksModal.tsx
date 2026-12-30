import { ExternalLink, ShieldCheck } from 'lucide-react';
import { Modal } from './Modal';
import { useApp } from '../state';
import { BUY_ME_A_COFFEE } from '../state';

export function HowItWorksModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { openUrl, dashboard } = useApp();
  const j = dashboard.jurisdiction;

  return (
    <Modal open={open} onClose={onClose} eyebrow="THE METHOD" title="How Unlisted opts you out" wide>
      <div className="how-intro">
        <p>
          Data brokers collect public records, phone directories, marketing data and online traces, then
          publish or sell profiles about you. Most people-search sites have their own opt-out, and privacy
          laws in many countries give you a right to have your data deleted. Unlisted turns that into a
          repeatable workflow.
        </p>
      </div>

      <ol className="how-steps">
        <li>
          <span className="how-num">01</span>
          <div>
            <h3>Find where you're listed</h3>
            <p>
              Where a site allows it, Unlisted scans automatically (Spokeo today) and matches only strong
              hits: your name plus a matching city, ZIP or street. Most brokers block automated checks, so
              for those Unlisted pre-fills the search in your real browser and you confirm the listing.
            </p>
          </div>
        </li>
        <li>
          <span className="how-num">02</span>
          <div>
            <h3>Prepare the removal request</h3>
            <p>
              Every listing gets a removal kit: the broker's exact opt-out page, its requirements, how long
              it usually takes, and a ready-to-send deletion email written under the law that applies where
              you live. Right now that's <strong>{j.shortLaw}</strong> for you ({j.countryName}) — with a{' '}
              {j.deadlineDays}-day deadline and a complaint route to the {j.authority}.
            </p>
          </div>
        </li>
        <li>
          <span className="how-num">03</span>
          <div>
            <h3>You submit it in your browser</h3>
            <p>
              Unlisted never fills in or submits forms behind your back, and it never tries to get around
              CAPTCHAs. You open the opt-out page (or send the prepared email from your own inbox), handle
              any verification the broker asks for, and mark the request as submitted with its confirmation
              reference.
            </p>
          </div>
        </li>
        <li>
          <span className="how-num">04</span>
          <div>
            <h3>Track the deadline and follow up</h3>
            <p>
              Each request records when it was sent, its follow-up date and the legal deadline for a reply.
              If the broker misses it, Unlisted has a follow-up email ready that cites the law and the
              regulator you can complain to.
            </p>
          </div>
        </li>
        <li>
          <span className="how-num">05</span>
          <div>
            <h3>Verify, and go again if you're re-listed</h3>
            <p>
              Brokers refresh their data and deleted profiles often come back. Re-scan or re-check to
              confirm removal. If a listing returns, Unlisted marks it <em>re-listed</em> and the removal
              kit is one click away again.
            </p>
          </div>
        </li>
      </ol>

      <div className="how-grid">
        <div className="how-note">
          <h4>What Unlisted does</h4>
          <ul>
            <li>Encrypts your details on this computer with Argon2id + AES-256-GCM.</li>
            <li>Scans only sites that allow automated requests; others are guided checks.</li>
            <li>Writes country-aware deletion requests — CCPA/CPRA, GDPR, UK GDPR, PIPEDA, LGPD, PDPA, APPI and more.</li>
            <li>Keeps a dated audit trail of every listing and request.</li>
          </ul>
        </div>
        <div className="how-note">
          <h4>What it can't do</h4>
          <ul>
            <li>Erase public records, court records, news articles or posts by other people.</li>
            <li>Un-leak breached data — change passwords and enable 2FA for that.</li>
            <li>Guarantee a broker complies. It can only help you track deadlines and escalate.</li>
            <li>Replace legal advice. Links and broker processes change; check before submitting.</li>
          </ul>
        </div>
      </div>

      <div className="modal-foot-row">
        <span className="how-legal">
          <ShieldCheck size={15} /> Unlisted is free and runs locally. If it helps,{' '}
          <button type="button" className="btn-link" onClick={() => openUrl(BUY_ME_A_COFFEE)}>
            buy me a coffee
          </button>
          .
        </span>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => openUrl('https://www.google.com/search?q=delete+personal+data+right+to+erasure+by+country')}
        >
          Learn about your rights <ExternalLink size={13} />
        </button>
      </div>
    </Modal>
  );
}
