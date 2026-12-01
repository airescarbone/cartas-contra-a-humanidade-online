import React from 'react';

export function RulesModal({ onClose }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 900, letterSpacing: '-0.03em' }}>
            Como Jogar
          </h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            Fechar
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: '0.92rem', lineHeight: 1.55 }}>
          <div>
            <h3 style={{ fontWeight: 800, marginBottom: 4 }}>Regras Básicas</h3>
            <p>
              Cada jogador começa com <strong>10 Cartas Brancas</strong>. O <strong>Juiz da Rodada</strong> revela
              uma <strong>Carta Preta</strong> e todos os outros enviam suas respostas viradas para baixo. O Juiz
              embaralha, revela e escolhe a melhor combinação, que vale <strong>1 Ponto Incrível</strong>.
            </p>
          </div>

          <div>
            <h3 style={{ fontWeight: 800, marginBottom: 4 }}>ESCOLHA 2 / COMPRE 2 e ESCOLHA 3</h3>
            <p>
              Cartas pretas especiais exigem 2 ou 3 cartas brancas <strong>em ordem</strong>. Em cartas{' '}
              <strong>COMPRE 2</strong>, todos compram 2 cartas extras antes de jogar.
            </p>
          </div>

          <div style={{ borderTop: '1.5px solid var(--border-subtle)', paddingTop: 12 }}>
            <h3 style={{ fontWeight: 800, marginBottom: 6 }}>Modos & Regras da Casa (configuráveis pelo Anfitrião)</h3>
            <ul style={{ paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <li><strong>Aposta (Gambling):</strong> Gaste 1 Ponto Incrível para jogar uma 2ª resposta na mesma rodada. Se perder, quem ganhar a rodada leva o ponto apostado.</li>
              <li><strong>Final Feliz (Happy Ending):</strong> Reserva a carta <em>"Faça um poema de três versos"</em> para o anfitrião encerrar a partida cerimonialmente.</li>
              <li><strong>Reiniciar o Universo:</strong> Troque quantas cartas quiser da sua mão gastando 1 Ponto Incrível.</li>
              <li><strong>Munição Extra (Packing Heat):</strong> Em cartas <em>ESCOLHA 2</em>, todos compram 1 carta extra.</li>
              <li><strong>Rando Cardrissian:</strong> Um bot fantasma joga 1 resposta aleatória por rodada. Se Rando vencer, todos perdem em vergonha eterna!</li>
              <li><strong>Deus Está Morto:</strong> Sem Juiz — todos votam na melhor resposta da rodada.</li>
              <li><strong>Sobrevivência do Mais Forte:</strong> Os jogadores se revezam eliminando 1 resposta por vez até sobrar a vencedora.</li>
              <li><strong>Negócio Sério:</strong> O Juiz ranqueia o Top 3 da rodada (1º = 3 pts, 2º = 2 pts, 3º = 1 pt).</li>
              <li><strong>Eu Nunca:</strong> Descarte cartas que não entendeu a qualquer momento, confessando sua ignorância no mural da sala.</li>
            </ul>
          </div>

          <div style={{ borderTop: '1.5px solid var(--border-subtle)', paddingTop: 12, fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
            Baseado em <em>Cards Against Humanity</em> (Licença Creative Commons BY-NC-SA 2.0). Uso estritamente não-comercial.
          </div>
        </div>
      </div>
    </div>
  );
}
