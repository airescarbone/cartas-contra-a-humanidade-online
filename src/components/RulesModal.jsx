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

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: '0.94rem', lineHeight: 1.55 }}>
          <div>
            <h3 style={{ fontWeight: 800, marginBottom: 4 }}>Regras Básicas</h3>
            <p>
              Para começar, cada jogador compra <strong>10 Cartas Brancas</strong>. Um jogador é escolhido
              aleatoriamente para iniciar como o <strong>Juiz da Rodada</strong> e revela uma{' '}
              <strong>Carta Preta</strong>.
            </p>
          </div>

          <p>
            Todos os outros jogadores respondem à pergunta ou preenchem a lacuna enviando{' '}
            <strong>1 Carta Branca</strong> virada para baixo (anônima).
          </p>

          <p>
            O Juiz da Rodada embaralha as respostas, revela cada combinação para o grupo e escolhe a sua favorita.
            Quem jogou a resposta vencedora ganha a Carta Preta como <strong>1 Ponto Incrível</strong>.
          </p>

          <p>
            Após a rodada, o próximo jogador se torna o Juiz da Rodada, e todos compram cartas até voltar a ter
            10 Cartas Brancas na mão.
          </p>

          <div style={{ borderTop: '1.5px solid #e0e0dc', paddingTop: 12 }}>
            <h3 style={{ fontWeight: 800, marginBottom: 4 }}>ESCOLHA 2 / COMPRE 2 e ESCOLHA 3</h3>
            <p>
              Algumas Cartas Pretas exibem <strong>ESCOLHA 2</strong> ou <strong>COMPRE 2 / ESCOLHA 3</strong> no
              canto inferior. Para respondê-las, jogue 2 ou 3 Cartas Brancas{' '}
              <strong>na ordem em que devem ser lidas</strong> — a ordem faz toda a diferença! Em cartas{' '}
              <strong>COMPRE 2</strong>, todos os jogadores (exceto o Juiz) compram 2 cartas extras antes de escolher.
            </p>
          </div>

          <div style={{ borderTop: '1.5px solid #e0e0dc', paddingTop: 12, fontSize: '0.8rem', color: '#666' }}>
            Baseado em <em>Cards Against Humanity</em> (Licença Creative Commons BY-NC-SA 2.0). Uso estritamente
            não-comercial.
          </div>
        </div>
      </div>
    </div>
  );
}
