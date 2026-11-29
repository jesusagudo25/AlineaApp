/** Decorative vector illustrations following the supplied authentication mockups. */
export function PasskeyIcon() {
  return <svg aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M15 6H9a3 3 0 0 0-3 3v6m27-9h6a3 3 0 0 1 3 3v6M6 33v6a3 3 0 0 0 3 3h6m18 0h6a3 3 0 0 0 3-3v-6M16 21v2m16-2v2m-16 9c4 5 12 5 16 0" />
  </svg>;
}

export function FinanceArtwork() {
  return <svg className="auth-finance-art" aria-hidden="true" viewBox="0 0 300 210" fill="none">
    <ellipse cx="143" cy="132" rx="116" ry="68" fill="#DCEFFD" />
    <g transform="rotate(9 157 105)" stroke="#0351AB" strokeWidth="3" strokeLinejoin="round">
      <rect x="116" y="26" width="87" height="145" rx="17" fill="#F8FCFF" />
      <path d="M146 36h26" strokeLinecap="round" />
      <rect x="134" y="112" width="12" height="23" rx="5" fill="#A6D8FA" stroke="none" />
      <rect x="154" y="94" width="12" height="41" rx="5" fill="#A6D8FA" stroke="none" />
      <rect x="174" y="70" width="12" height="65" rx="5" fill="#A6D8FA" stroke="none" />
    </g>
    <g transform="rotate(-8 97 155)" stroke="#0351AB" strokeWidth="3">
      <rect x="53" y="129" width="85" height="56" rx="12" fill="#E8F4FD" />
      <rect x="65" y="141" width="16" height="12" rx="3" fill="#A6D8FA" stroke="none" />
      <path d="M110 171h15" stroke="#78B8EB" strokeWidth="5" strokeLinecap="round" />
    </g>
    <g stroke="#0351AB" strokeWidth="2.5" fill="#E8F4FD">
      <path d="M209 155v30c0 7 45 7 45 0v-30" /><ellipse cx="231.5" cy="155" rx="22.5" ry="8" fill="white" />
      <path d="M209 165c0 10 45 10 45 0m-45 10c0 10 45 10 45 0" />
    </g>
    <path d="m211 24 3-12m8 19 10-9m-4 20 12-2" stroke="#078DEE" strokeWidth="3.5" strokeLinecap="round" />
  </svg>;
}

export function StepArtwork({ complete }: { complete: boolean }) {
  return <span className="auth-step-art" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {complete ? <><circle cx="24" cy="24" r="17" /><path d="m16 24 6 6 11-12" /></> : <><path d="m24 5 15 6v12c0 10-15 18-15 18S9 33 9 23V11Z" /><circle cx="24" cy="21" r="3" /><path d="M24 24v5" /></>}
  </svg></span>;
}
