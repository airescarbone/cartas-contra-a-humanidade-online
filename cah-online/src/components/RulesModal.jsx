import React from 'react';
import { Icon } from './Icons';
import { BottomSheet } from './BottomSheet';

export function RulesModal({ onClose }) {
  return (
    <BottomSheet onClose={onClose}>
      <div className="sheet__head">
        <h2 className="sheet__title">Regras & Modos de Jogo</h2>
        <button type="button" className="btn-icon" onClick={onClose} aria-label="Fechar">
          <Icon name="close" />
        </button>
      </div>

      <div className="form-stack" style={{ fontSize: '0.87rem', color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
        <div>
          <h3 style={{ fontWeight: 700, color: 'var(--ink-primary)', marginBottom: 4 }}>O Básico</h3>
          <p>
            Você começa com <strong>10 Cartas Brancas</strong>. A cada rodada sai uma <strong>Carta Preta</strong> —
            jogue a resposta mais absurda. Toque no botão <strong>?</strong> no topo a qualquer momento para ver o
            passo a passo do modo ativo.
          </p>
        </div>

        <div style={{ borderTop: '1px solid var(--hairline)', paddingTop: 10 }}>
          <h3 style={{ fontWeight: 700, color: 'var(--ink-primary)', marginBottom: 5 }}>Modos para 2 Jogadores</h3>
          <ul style={{ paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 5 }}>
            <li>
              <strong style={{ color: 'var(--ink-primary)' }}>Mente Suja:</strong> O Alvo escolhe 1 carta secreta e o
              jogo mistura 3 iscas. O Detetive tenta adivinhar!
            </li>
            <li>
              <strong style={{ color: 'var(--ink-primary)' }}>Frankenstein:</strong> Cada um preenche metade de uma
              carta de 2 lacunas às cegas e votam se virou Obra-Prima!
            </li>
            <li>
              <strong style={{ color: 'var(--ink-primary)' }}>Presente de Grego:</strong> Sabote a Carta Preta do
              amigo — mas 50% das vezes as pretas trocam na revelação!
            </li>
          </ul>
        </div>

        <div style={{ borderTop: '1px solid var(--hairline)', paddingTop: 10 }}>
          <h3 style={{ fontWeight: 700, color: 'var(--ink-primary)', marginBottom: 5 }}>
            Modos em Grupo, Timer & Regras da Casa
          </h3>
          <ul style={{ paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 5 }}>
            <li>
              <strong style={{ color: 'var(--ink-primary)' }}>Timer no Modo Clássico:</strong> O Anfitrião pode
              definir 30s, 45s, 60s, 90s, 120s ou Infinito no Lobby ou ao vivo pelo painel Admin.
            </li>
            <li>
              <strong style={{ color: 'var(--ink-primary)' }}>Regras da Casa:</strong> Aposta, Final Feliz, Reiniciar
              o Universo, Munição Extra, Rando (Bot) e Eu Nunca.
            </li>
          </ul>
        </div>

        <div style={{ borderTop: '1px solid var(--hairline)', paddingTop: 10, fontSize: '0.74rem', color: 'var(--ink-tertiary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span>Atalhos no PC: teclas 1–0 selecionam cartas · Enter confirma · Espaço revela · ←/→ navegam · Esc fecha.</span>
          <span>Baseado em <em>Cards Against Humanity</em> (Licença Creative Commons BY-NC-SA 2.0). Uso não-comercial.</span>
        </div>
      </div>
    </BottomSheet>
  );
}
