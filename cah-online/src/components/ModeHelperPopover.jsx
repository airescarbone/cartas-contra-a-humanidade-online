import React from 'react';
import { Icon } from './Icons';
import { BottomSheet } from './BottomSheet';

export const MODE_GUIDE = {
  CLASSIC: {
    name: 'Clássico',
    badge: '3+ jogadores',
    shortDesc: 'O Juiz lê a Carta Preta e escolhe a mais absurda.',
    icon: 'crown',
    tagline: 'O Juiz lê a Carta Preta e escolhe a resposta mais absurda.',
    steps: [
      { n: '1', title: 'Escolha em segredo', desc: 'Cada jogador (menos o Juiz) envia sua melhor Carta Branca.' },
      { n: '2', title: 'Revelação com Spotlight', desc: 'Cada carta revelada encaixa direto na Carta Preta em destaque.' },
      { n: '3', title: 'Ponto Incrível', desc: 'Quem o Juiz escolher leva +1 ponto e o papel de Juiz gira.' },
    ],
  },
  MENTE_SUJA: {
    name: 'Mente Suja',
    badge: '2P · Blefe',
    shortDesc: 'Descubra qual carta seu amigo jogou entre 3 iscas.',
    icon: 'eye',
    tagline: 'Blefe e leitura de mente: descubra qual carta o Alvo escolheu!',
    steps: [
      { n: '1', title: 'Alvo escolhe', desc: 'O Alvo escolhe 1 carta em segredo para a Carta Preta.' },
      { n: '2', title: '3 iscas na mesa', desc: 'O jogo mistura a escolha dele com 3 cartas aleatórias do baralho.' },
      { n: '3', title: 'Detetive chuta', desc: 'Acertou? Detetive +1 pt! Errou? Alvo +1 pt por enganar!' },
    ],
  },
  FRANKENSTEIN: {
    name: 'Frankenstein',
    badge: '2P · Coop',
    shortDesc: 'Montem uma frase de 2 lacunas juntos às cegas.',
    icon: 'bolt',
    tagline: 'Construam uma frase monstruosa juntos — cada um preenche metade às cegas!',
    steps: [
      { n: '1', title: 'Metades secretas', desc: 'Um preenche a 1ª lacuna e o outro a 2ª, sem ver o que o outro colocou.' },
      { n: '2', title: 'Revelação do monstro', desc: 'As duas metades se juntam na Carta Preta formando um caos inédito.' },
      { n: '3', title: 'Obra-Prima ou Desastre', desc: 'Se os dois votarem "Obra-Prima!", a dupla soma +1 ponto junto!' },
    ],
  },
  PRESENTE_DE_GREGO: {
    name: 'Presente de Grego',
    badge: '2P · Twist 50%',
    shortDesc: 'Sabote o amigo — mas as pretas podem trocar!',
    icon: 'shuffle',
    tagline: 'Sabote a Carta Preta do amigo — mas 50% das vezes as pretas trocam de lado!',
    steps: [
      { n: '1', title: 'Sabotagem', desc: 'Você vê a Carta Preta do amigo e manda uma carta pra ferrar a frase dele.' },
      { n: '2', title: 'Plot Twist 50%', desc: 'Na revelação, 50% das vezes as Cartas Pretas trocam e o feitiço vira!' },
      { n: '3', title: 'Melhor combo', desc: 'Os dois votam em qual combinação final ficou mais absurda.' },
    ],
  },
  SERIOUS_BUSINESS: {
    name: 'Negócio Sério',
    badge: '3+ · Top 3',
    shortDesc: 'O Juiz monta um pódio de 3, 2 e 1 ponto.',
    icon: 'trophy',
    tagline: 'Em vez de 1 vencedor, o Juiz monta um pódio Top 3 na rodada.',
    steps: [
      { n: '1', title: 'Todos respondem', desc: 'Os jogadores enviam suas respostas anônimas para o Juiz.' },
      { n: '2', title: 'Pódio da rodada', desc: 'O Juiz seleciona o 1º, 2º e 3º lugar em ordem.' },
      { n: '3', title: 'Pontuação 3-2-1', desc: '1º lugar = 3 pts, 2º = 2 pts e 3º = 1 pt.' },
    ],
  },
  GOD_IS_DEAD: {
    name: 'Deus Está Morto',
    badge: '2+ · Votação',
    shortDesc: 'Sem Juiz — todos jogam e votam na melhor.',
    icon: 'users',
    tagline: 'Sem Juiz! Todos jogam e todos votam na melhor carta.',
    steps: [
      { n: '1', title: 'Todos jogam', desc: 'Ninguém fica de fora — todo mundo envia sua Carta Branca.' },
      { n: '2', title: 'Votação aberta', desc: 'Toque nas cartas para ler na Preta e vote na melhor (menos na sua).' },
      { n: '3', title: 'Maioria vence', desc: 'A resposta mais votada leva +1 Ponto Incrível.' },
    ],
  },
  SURVIVAL: {
    name: 'Sobrevivência',
    badge: '3+ · Eliminação',
    shortDesc: 'Eliminem 1 carta por vez até sobrar a campeã.',
    icon: 'bolt',
    tagline: 'Eliminação em turnos até restar apenas a carta mais engraçada.',
    steps: [
      { n: '1', title: 'Todos respondem', desc: 'Cada jogador envia sua carta anônima para a mesa.' },
      { n: '2', title: 'Corte por turno', desc: 'Na sua vez, elimine a resposta que achar menos engraçada.' },
      { n: '3', title: 'Última de pé', desc: 'A última carta sobrevivente vence a rodada (+1 pt).' },
    ],
  },
};

export function ModeHelperPopover({ mode, currentTip, isFirstRoundIntro, onClose }) {
  const info = MODE_GUIDE[mode] || MODE_GUIDE.CLASSIC;

  return (
    <BottomSheet onClose={onClose}>
      <div className="sheet__head">
        <div>
          <span className="pill-tag pill-tag--solid" style={{ marginBottom: 6 }}>
            {info.badge}
          </span>
          <h2 className="sheet__title">Como jogar: {info.name}</h2>
        </div>
        <button type="button" className="btn-icon" onClick={onClose} aria-label="Fechar">
          <Icon name="close" />
        </button>
      </div>

      <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)', marginBottom: 14 }}>{info.tagline}</p>

      <div className="helper-steps">
        {info.steps.map((s) => (
          <div key={s.n} className="helper-step">
            <span className="helper-step__num tabular">{s.n}</span>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{s.title}</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', lineHeight: 1.35 }}>
                {s.desc}
              </div>
            </div>
          </div>
        ))}
      </div>

      {currentTip && (
        <div className="helper-live">
          <div
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              opacity: 0.72,
            }}
          >
            Agora na mesa
          </div>
          <div style={{ fontWeight: 700, fontSize: '0.88rem', marginTop: 2 }}>{currentTip}</div>
        </div>
      )}

      <button type="button" className="btn btn-primary" style={{ width: '100%', marginTop: 16 }} onClick={onClose}>
        {isFirstRoundIntro ? 'Entendi, bora jogar!' : 'Fechar dica'}
      </button>
    </BottomSheet>
  );
}
