import type { HTMLAttributes } from "react";

export interface PlayerTileProps extends HTMLAttributes<HTMLElement> {
  name: string;
  status: string;
  roleLabel?: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return Array.from(parts[0]).slice(0, 2).join("").toLocaleUpperCase();
  return `${Array.from(parts[0])[0]}${Array.from(parts.at(-1) ?? "")[0]}`.toLocaleUpperCase();
}

export function PlayerTile({
  className = "",
  name,
  roleLabel,
  status,
  ...props
}: PlayerTileProps) {
  return (
    <article
      {...props}
      className={`ui-player-tile${className ? ` ${className}` : ""}`}
    >
      <span aria-hidden="true" className="ui-player-tile__initials">
        {getInitials(name)}
      </span>
      <span className="ui-player-tile__details">
        <span className="ui-player-tile__name">{name}</span>
        <span className="ui-player-tile__status">{status}</span>
        {roleLabel && <span className="ui-player-tile__role">{roleLabel}</span>}
      </span>
    </article>
  );
}
