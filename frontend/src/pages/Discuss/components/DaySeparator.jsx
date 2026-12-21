export default function DaySeparator({ label }) {
  return (
    <div className="discuss-day-separator" role="separator" aria-label={label}>
      <span>{label}</span>
    </div>
  );
}
