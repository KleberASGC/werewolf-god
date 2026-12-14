import { useMemo, useState } from "react";
import { ROLE_FACTIONS, ROLE_MORE_INFO, ROLE_SUMMARIES } from "../content/roles";
import { ROLE_IDS, ROLE_LABELS, type RoleId } from "../domain/ruleset-v1";
import { RoleIllustration } from "../ui/RoleEmblem";
import { Card } from "../ui/primitives";

export function CharactersScreen() {
  const [query, setQuery] = useState("");
  const [faction, setFaction] = useState<"all" | "werewolves" | "villagers">("all");
  const filteredRoles = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("pt-BR");
    return ROLE_IDS.filter((role) => {
      const matchesFaction = faction === "all" ||
        (faction === "werewolves" ? role === "werewolf" : role !== "werewolf");
      return matchesFaction && (!needle ||
        ROLE_LABELS[role].toLocaleLowerCase("pt-BR").includes(needle) ||
        ROLE_SUMMARIES[role].toLocaleLowerCase("pt-BR").includes(needle));
    });
  }, [faction, query]);

  return (
    <main className="outside-screen characters-screen">
      <header className="outside-screen__heading">
        <div>
          <p className="outside-screen__eyebrow">GUIA DE REGRAS</p>
          <h1>Personagens</h1>
          <p>Consulte as cartas sem sair da mesa. Estes textos não alteram as regras da partida.</p>
        </div>
      </header>
      <div className="characters-screen__filters">
        <label>
          <span>Buscar personagem</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            placeholder="Ex.: Vidente"
          />
        </label>
        <label>
          <span>Filtrar por time</span>
          <select value={faction} onChange={(event) => setFaction(event.currentTarget.value as typeof faction)}>
            <option value="all">Todos os times</option>
            <option value="werewolves">Lobisomens</option>
            <option value="villagers">Aldeões</option>
          </select>
        </label>
      </div>
      {filteredRoles.length === 0 ? (
        <Card className="outside-screen__empty">
          <h2>Nenhum personagem encontrado.</h2>
          <p>Tente outro nome ou remova o filtro.</p>
        </Card>
      ) : (
        <div className="character-catalog">
          {filteredRoles.map((role: RoleId) => (
            <Card className={`character-card character-card--${role}`} key={role}>
              <div className="character-card__art"><RoleIllustration role={role} /></div>
              <div className="character-card__copy">
                <p className="outside-screen__eyebrow">{ROLE_FACTIONS[role]}</p>
                <h2>{ROLE_LABELS[role]}</h2>
                <p>{ROLE_SUMMARIES[role]}</p>
                {ROLE_MORE_INFO[role] && (
                  <details>
                    <summary>Ler mais</summary>
                    <ul>{ROLE_MORE_INFO[role]?.map((detail) => <li key={detail}>{detail}</li>)}</ul>
                  </details>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </main>
  );
}
