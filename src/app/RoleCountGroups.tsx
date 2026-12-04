import { useId } from "react";
import { ROLE_LABELS, type RoleId } from "../domain/ruleset-v1";
import { ROLE_DESCRIPTIONS, ROLE_TEAMS } from "../content/roles";

function RoleCountField({
  role,
  value,
  onChange,
}: {
  role: RoleId;
  value: number;
  onChange: (value: number) => void;
}) {
  const inputId = useId();

  return (
    <div className="role-count">
      <label htmlFor={inputId}>{ROLE_LABELS[role]}</label>
      <details className="role-info">
        <summary aria-label={`Informações sobre ${ROLE_LABELS[role]}`}>i</summary>
        <span>{ROLE_DESCRIPTIONS[role]}</span>
      </details>
      <input
        id={inputId}
        aria-label={`Quantidade de ${ROLE_LABELS[role]}`}
        max={role === "cursed" || role === "revealer" || role === "cupid" || role === "hooker" || role === "mentalist" || role === "priest" ? 1 : 75}
        min={0}
        onChange={(event) => onChange(Number(event.target.value))}
        type="number"
        value={value}
      />
    </div>
  );
}

export function RoleCountGroups({
  roleCounts,
  onChange,
}: {
  roleCounts: Record<RoleId, number>;
  onChange: (role: RoleId, value: number) => void;
}) {
  return (
    <>
      {ROLE_TEAMS.map((team) => (
        <fieldset className="role-team" key={team.id}>
          <legend>{team.label}</legend>
          <div className="role-counts">
            {team.roles.map((role) => (
              <RoleCountField
                key={role}
                onChange={(value) => onChange(role, value)}
                role={role}
                value={roleCounts[role]}
              />
            ))}
          </div>
        </fieldset>
      ))}
    </>
  );
}
