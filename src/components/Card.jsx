import React from 'react';

export function CahLogoIcon({ variant = 'white', size = 18 }) {
  const isBlackCard = variant === 'black';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect
        x="2"
        y="5"
        width="11"
        height="15"
        rx="1.5"
        transform="rotate(-10 2 5)"
        fill={isBlackCard ? '#555555' : '#999999'}
      />
      <rect
        x="6.5"
        y="4"
        width="11"
        height="15"
        rx="1.5"
        transform="rotate(2 6.5 4)"
        fill={isBlackCard ? '#aaaaaa' : '#555555'}
      />
      <rect
        x="11"
        y="4.5"
        width="11"
        height="15"
        rx="1.5"
        transform="rotate(14 11 4.5)"
        fill={isBlackCard ? '#ffffff' : '#0c0c0c'}
      />
    </svg>
  );
}

export function BlackCard({ card, previewAnswers = [], highlightSlot = null, badgeLabel = null }) {
  if (!card) return null;

  const renderTextWithBlanks = () => {
    const parts = card.text.split('______');
    if (parts.length === 1) {
      return (
        <>
          <span>{card.text}</span>
          {previewAnswers.filter(Boolean).length > 0 && (
            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
              {previewAnswers.map((ans, idx) =>
                ans ? (
                  <div key={idx} className="cah-card__blank-fill" style={{ display: 'inline-block' }}>
                    {ans}
                  </div>
                ) : null
              )}
            </div>
          )}
        </>
      );
    }

    const formatFill = (ans, nextPart) => {
      if (!ans) return '';
      const trimmed = ans.trim();
      // Avoid double punctuation like "Uma maldição cigana.." or mid-sentence periods
      if (trimmed.endsWith('.') && !trimmed.endsWith('...') && nextPart) {
        const startsWithPunctOrText = /^[.,?!:;)\s\wáéíóúâêôãõçÁÉÍÓÚÂÊÔÃÕÇ/]/i.test(nextPart);
        if (startsWithPunctOrText) return trimmed.slice(0, -1);
      }
      return trimmed;
    };

    return parts.map((part, idx) => (
      <React.Fragment key={idx}>
        {part}
        {idx < parts.length - 1 && (
          <span
            className={`cah-card__blank-fill ${highlightSlot === idx ? 'is-active-slot' : ''}`}
          >
            {previewAnswers[idx]
              ? formatFill(previewAnswers[idx], parts[idx + 1])
              : highlightSlot === idx
              ? '[SUA LACUNA]'
              : '________'}
          </span>
        )}
      </React.Fragment>
    ));
  };

  const hasBadges = card.pick > 1 || card.draw > 0;

  return (
    <div className="cah-card cah-card--black">
      {badgeLabel && <div className="cah-card__eyebrow">{badgeLabel}</div>}
      <div className="cah-card__text">{renderTextWithBlanks()}</div>

      <div className="cah-card__footer">
        <div className="cah-card__brand">
          <CahLogoIcon variant="black" size={16} />
          <span>{hasBadges ? 'CAH' : 'Cartas Contra a Humanidade'}</span>
        </div>

        {hasBadges && (
          <div className="cah-card__badges">
            {card.draw > 0 && (
              <div className="cah-badge">
                <span>COMPRE</span>
                <span className="cah-badge__circle">{card.draw}</span>
              </div>
            )}
            {card.pick > 1 && (
              <div className="cah-badge">
                <span>ESCOLHA</span>
                <span className="cah-badge__circle">{card.pick}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function WhiteCard({
  card,
  interactive = false,
  selectedOrder = 0,
  isWinner = false,
  animateFlip = false,
  onClick,
  blankValue = '',
  onBlankChange,
}) {
  const classes = [
    'cah-card',
    'cah-card--white',
    interactive ? 'is-interactive' : '',
    selectedOrder > 0 ? 'is-selected' : '',
    isWinner ? 'cah-card--winner' : '',
    animateFlip ? 'anim-flip-in' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={classes}
      onClick={interactive ? onClick : undefined}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
    >
      {selectedOrder > 0 && <div className="cah-order-pill">{selectedOrder}</div>}

      {card.isBlank && interactive ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              color: '#666',
            }}
          >
            Carta em Branco
          </span>
          <textarea
            value={blankValue}
            onChange={(e) => onBlankChange?.(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            placeholder="Escreva sua resposta..."
            maxLength={120}
            rows={3}
            style={{
              width: '100%',
              resize: 'none',
              border: '1.5px dashed #999',
              borderRadius: 8,
              padding: 6,
              fontSize: '0.86rem',
              fontWeight: 700,
              background: '#fafafa',
              color: '#0c0c0c',
            }}
          />
        </div>
      ) : (
        <div className="cah-card__text">{card.text}</div>
      )}

      <div className="cah-card__footer">
        <div className="cah-card__brand">
          <CahLogoIcon variant="white" size={14} />
          <span>Cartas Contra a Humanidade</span>
        </div>
      </div>
    </div>
  );
}

export function FacedownCard({ label = 'Virada para baixo', onClick }) {
  return (
    <div
      className={`cah-card cah-card--facedown ${onClick ? 'is-interactive' : ''}`}
      onClick={onClick}
      style={{ cursor: onClick ? 'pointer' : 'default' }}
    >
      <CahLogoIcon variant="white" size={26} />
      <span
        style={{
          marginTop: 8,
          fontSize: '0.72rem',
          fontWeight: 800,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          color: '#666',
          textAlign: 'center',
        }}
      >
        {label}
      </span>
    </div>
  );
}
