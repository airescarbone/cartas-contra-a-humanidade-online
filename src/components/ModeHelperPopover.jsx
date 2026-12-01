import React from 'react';

export const MODE_GUIDE = {
  CLASSIC: {
    name: 'Clássico',
    badge: '3+ jogadores',
    tagline: 'O Juiz lê a Carta Preta e escolhe a resposta mais absurda.',
    steps: [
      { n: '1', title: 'Escolha em segredo', desc: 'Cada jogador (menos o Juiz) envia sua melhor Carta Branca.' },
      { n: '2', title: 'Revelação anônima', desc: 'O Juiz embaralha e vira as cartas na mesa sem saber quem jogou.' },
      { n: '3', title: 'Ponto Incrível', desc: 'Quem o Juiz escolher leva +1 ponto e o papel de Juiz gira.' },
    ],
  },
  SERIOUS_BUSINESS: {
    name: 'Negócio Sério',
    badge: '3+ jogadores',
    tagline: 'Em vez de 1 vencedor, o Juiz monta um pódio Top 3 na rodada.',
    steps: [
      { n: '1', title: 'Todos respondem', desc: 'Os jogadores enviam suas respostas anônimas para o Juiz.' },
      { n: '2', title: 'Pódio da rodada', desc: 'O Juiz seleciona o 1º, 2º e 3º lugar em ordem.' },
      { n: '3', title: 'Pontuação 3-2-1', desc: '1º lugar = 3 pts, 2º = 2 pts e 3º = 1 pt.' },
    ],
  },
  GOD_IS_DEAD: {
    name: 'Deus Está Morto',
    badge: '2+ jogadores',
    tagline: 'Sem Juiz! Todos jogam e todos votam na melhor carta.',
    steps: [
      { n: '1', title: 'Todos jogam', desc: 'Ninguém fica de fora — todo mundo envia sua Carta Branca.' },
      { n: '2', title: 'Votação aberta', desc: 'As respostas são reveladas e você vota na melhor (menos na sua).' },
      { n: '3', title: 'Maioria vence', desc: 'A resposta mais votada leva +1 Ponto Incrível.' },
    ],
  },
  SURVIVAL: {
    name: 'Sobrevivência',
    badge: '3+ jogadores',
    tagline: 'Eliminação em turnos até sobrar apenas a carta mais engraçada.',
    steps: [
      { n: '1', title: 'Todos respondem', desc: 'Cada jogador envia sua carta anônima para a mesa.' },
      { n: '2', title: 'Corte por turno', desc: 'Na sua vez, elimine a resposta que achar menos engraçada.' },
      { n: '3', title: 'Última de pé', desc: 'A última carta sobrevivente vence a rodada (+1 pt).' },
    ],
  },
  MENTE_SUJA: {
    name: 'Mente Suja',
    badge: '2+ jogadores · Competitivo',
    tagline: 'Blefe e leitura de mente: descubra qual carta seu amigo escolheu!',
    steps: [
      { n: '1', title: 'Alvo escolhe', desc: 'O Alvo escolhe 1 carta em segredo para a Carta Preta.' },
      { n: '2', title: '3 iscas na mesa', desc: 'O jogo mistura a escolha dele com 3 cartas aleatórias do baralho.' },
      { n: '3', title: 'Detetive chuta', desc: 'Acertou? Detetive +1 pt! Errou? Alvo +1 pt por enganar!' },
    ],
  },
  FRANKENSTEIN: {
    name: 'Frankenstein',
    badge: '2 jogadores · Cooperativo',
    tagline: 'Construam uma frase monstruosa juntos — cada um preenche metade às cegas!',
    steps: [
      { n: '1', title: 'Metades secretas', desc: 'Um preenche a 1ª lacuna e o outro a 2ª, sem ver o que o outro colocou.' },
      { n: '2', title: 'Revelação do monstro', desc: 'As duas metades se juntam na Carta Preta formando um caos inédito.' },
      { n: '3', title: 'Obra-Prima ou Desastre', desc: 'Se os dois votarem "Obra-Prima!", a dupla soma +1 ponto junto!' },
    ],
  },
  PRESENTE_DE_GREGO: {
    name: 'Presente de Grego',
    badge: '2 jogadores · Competitivo',
    tagline: 'Sabote a Carta Preta do amigo — mas 50% das vezes as pretas trocam de lado!',
    steps: [
      { n: '1', title: 'Sabotagem', desc: 'Você vê a Carta Preta do amigo e manda uma carta pra ferrar a frase dele.' },
      { n: '2', title: 'Plot Twist 50%', desc: 'Na revelação, 50% das vezes as Cartas Pretas trocam e o feitiço vira!' },
      { n: '3', title: 'Melhor combo', desc: 'Os dois votam em qual combinação final ficou mais absurda.' },
    ],
  },
};

export function ModeHelperPopover({ mode, currentTip, isFirstRoundIntro, onClose }) {
  const info = MODE_GUIDE[mode] || MODE_GUIDE.CLASSIC;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box helper-box" onClick={(e) => e.stopPropagation()}>
        <div className="helper-box__top">
          <div>
            <span className="tag tag--black" style={{ marginBottom: 6 }}>
              {info.badge}
            </span>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 900, letterSpacing: '-0.03em' }}>
              Como jogar: {info.name}
            </h2>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            ✕
          </button>
        </div>

        <p style={{ fontSize: '0.94rem', fontWeight: 600, color: 'var(--ink-muted)', marginBottom: 14 }}>
          {info.tagline}
        </p>

        <div className="helper-steps">
          {info.steps.map((s) => (
            <div key={s.n} className="helper-step">
              <div className="helper-step__num">{s.n}</div>
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.88rem' }}>{s.title}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', lineHeight: 1.35 }}>
                  {s.desc}
                </div>
              </div>
            </div>
          ))}
        </div>

        {currentTip && (
          <div className="helper-live-tip">
            <span style={{ fontSize: '0.7rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.05em', opacity: 0.75 }}>
              Agora é com você
            </span>
            <div style={{ fontWeight: 800, fontSize: '0.9rem', marginTop: 2 }}>{currentTip}</div>
          </div>
        )}

        <button className="btn btn-primary" style={{ width: '100%', marginTop: 14 }} onClick={onClose}>
          {isFirstRoundIntro ? 'Entendi, bora jogar!' : 'Fechar dica'}
        </button>
      </div>
    </div>
  );
}
