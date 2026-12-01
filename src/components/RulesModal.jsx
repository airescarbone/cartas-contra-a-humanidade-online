import React from 'react';

export function RulesModal({ onClose }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 style={{ fontSize: '1.3rem', fontWeight: 900, letterSpacing: '-0.03em' }}>
            Regras & Modos de Jogo
          </h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            Fechar
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: '0.88rem', lineHeight: 1.5 }}>
          <div>
            <h3 style={{ fontWeight: 800, marginBottom: 4 }}>O Básico (em 15 segundos)</h3>
            <p>
              Você começa com <strong>10 Cartas Brancas</strong>. A cada rodada sai uma <strong>Carta Preta</strong>{' '}
              — jogue a resposta mais absurda ou engraçada. Use o botão <strong>?</strong> no topo da sala a qualquer
              momento para ver o passo a passo do modo ativo!
            </p>
          </div>

          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10 }}>
            <h3 style={{ fontWeight: 800, marginBottom: 5 }}>Modos para 2 Jogadores</h3>
            <ul style={{ paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 5 }}>
              <li><strong>Mente Suja (Competitivo):</strong> O Alvo escolhe 1 carta em segredo e o jogo mistura 3 iscas. O Detetive tenta adivinhar!</li>
              <li><strong>Frankenstein (Cooperativo):</strong> Cada um preenche metade de uma carta de 2 lacunas às cegas e votam se virou Obra-Prima!</li>
              <li><strong>Presente de Grego (Competitivo):</strong> Sabote a Carta Preta do amigo — mas 50% das vezes as pretas trocam de lado na revelação!</li>
            </ul>
          </div>

          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10 }}>
            <h3 style={{ fontWeight: 800, marginBottom: 5 }}>Modos em Grupo & Regras da Casa</h3>
            <ul style={{ paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 5 }}>
              <li><strong>Clássico / Negócio Sério / Deus Está Morto / Sobrevivência:</strong> escolha se o julgamento será por Juiz, Top 3, votação aberta ou eliminação.</li>
              <li><strong>Aposta, Final Feliz, Reiniciar o Universo, Munição Extra, Rando (Bot) e Eu Nunca:</strong> todas ativáveis no lobby pelo Anfitrião.</li>
            </ul>
          </div>

          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10, fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
            Baseado em <em>Cards Against Humanity</em> (Licença Creative Commons BY-NC-SA 2.0). Uso estritamente não-comercial.
          </div>
        </div>
      </div>
    </div>
  );
}
