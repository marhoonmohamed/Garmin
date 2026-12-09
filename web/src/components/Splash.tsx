// Opening screen: the barbell logo appears in the middle, then "LIFT" slides
// out beside it and the pair settles in the centre.
export function Splash({ leaving }: { leaving?: boolean }) {
  return (
    <div className={'splash' + (leaving ? ' leaving' : '')} aria-label="Lift">
      <div className="splash-row">
        <svg className="splash-logo" viewBox="66 148 380 216" aria-hidden="true">
          <rect x="114" y="236" width="284" height="40" />
          <rect x="72" y="154" width="42" height="204" rx="21" />
          <rect x="398" y="154" width="42" height="204" rx="21" />
          <rect x="124" y="184" width="42" height="144" rx="21" />
          <rect x="346" y="184" width="42" height="144" rx="21" />
        </svg>
        <span className="splash-word">
          <span>LIFT</span>
        </span>
      </div>
    </div>
  );
}
