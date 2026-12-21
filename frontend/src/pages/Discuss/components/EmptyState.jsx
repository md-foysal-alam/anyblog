export default function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="discuss-empty">
      {Icon && (
        <span className="discuss-empty-icon" aria-hidden="true">
          <Icon size={19} />
        </span>
      )}
      {title && <p className="discuss-empty-title">{title}</p>}
      {children && <p className="muted discuss-empty-text">{children}</p>}
      {action}
    </div>
  );
}
