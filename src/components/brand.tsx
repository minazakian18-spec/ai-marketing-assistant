export function Brand({ className = "" }: { className?: string }) {
  return (
    <span className={`mafix-brand ${className}`}>
      <img
        className="mafix-mark"
        src="/mafix-mark.svg"
        width={35}
        height={35}
        alt=""
        aria-hidden="true"
      />
      <span className="mafix-wordmark">Mafix</span>
    </span>
  );
}
