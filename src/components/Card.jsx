import React from 'react';

export function CahLogoIcon({ variant = 'white', size = 16 }) {
  const onBlack = variant === 'black';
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
        rx="1.8"
        transform="rotate(-10 2 5)"
        fill={onBlack ? '#52525b' : '#a1a1aa'}
      />
      <rect
        x="6.5"
        y="4"
        width="11"
        height="15"
        rx="1.8"
        transform="rotate(2 6.5 4)"
        fill={onBlack ? '#a1a1aa' : '#52525b'}
      />
      <rect
        x="11"
        y="4.5"
        width="11"
        height="15"
        rx="1.8"
        transform="rotate(14 11 4.5)"
        fill={onBlack ? '#ffffff' : '#111113'}
      />
    </svg>
  );
}

export function getOpticalTypeClass(text) {
  const len = (text || '').trim().length;
  if (len <= 22) return 'len-short';
  if (len <= 58) return 'len-medium';
  if (len <= 92) return 'len-long';
  if (len <= 125) return 'len-xlong';
  if (len <= 165) return 'len-xxlong';
  return 'len-xxxlong';
}

function formatFill(ans, nextPart) {
  if (!ans) return '';
  const trimmed = ans.trim();
  if (trimmed.endsWith('.') && !trimmed.endsWith('...') && nextPart) {
    if (/^[.,?!:;)\s\wáéíóúâêôãõçÁÉÍÓÚÂÊÔÃÕÇ/]/i.test(nextPart)) {
      return trimmed.slice(0, -1);
    }
  }
  return trimmed;
}

export function BlackCard({
  card,
  previewAnswers = [],
  highlightSlot = null,
  badgeLabel = null,
  sizeClass = 'cah-card--size-black',
  dealAnim = false,
}) {
  if (!card) return null;

  const combinedText = card.text + ' ' + previewAnswers.filter(Boolean).join(' ');
  const effectiveLen = combinedText.trim().length + (badgeLabel ? 46 : 0);
  const lenClass = getOpticalTypeClass('x'.repeat(effectiveLen));

  const renderTextWithBlanks = () => {
    const parts = card.text.split('______');
    if (parts.length === 1) {
      const fills = previewAnswers.filter(Boolean);
      return (
        <>
          <span>{card.text}</span>
          {fills.length > 0 && (
            <div style={{ marginTop: 9, display: 'flex', flexDirection: 'column', gap: 4 }}>
              {fills.map((ans, idx) => (
                <span
                  key={idx}
                  className="cah-blank is-filled"
                  style={{ display: 'inline-block', alignSelf: 'flex-start' }}
                >
                  {ans}
                </span>
              ))}
            </div>
          )}
        </>
      );
    }

    return parts.map((part, idx) => (
      <React.Fragment key={idx}>
        {part}
        {idx < parts.length - 1 && (
          <span
            className={
              previewAnswers[idx]
                ? 'cah-blank is-filled'
                : highlightSlot === idx
                ? 'cah-blank is-active-slot'
                : 'cah-blank'
            }
          >
            {previewAnswers[idx]
              ? formatFill(previewAnswers[idx], parts[idx + 1])
              : highlightSlot === idx
              ? 'SUA LACUNA'
              : '________'}
          </span>
        )}
      </React.Fragment>
    ));
  };

  const hasBadges = card.pick > 1 || card.draw > 0;

  return (
    <div
      className={`cah-card cah-card--black ${sizeClass} ${dealAnim ? 'anim-black-deal' : ''}`}
      data-tilt="true"
    >
      <div className="cah-card__body">
        {badgeLabel && <div className="cah-card__eyebrow">{badgeLabel}</div>}
        <div className={`cah-card__text ${lenClass}`}>{renderTextWithBlanks()}</div>
      </div>

      <div className="cah-card__footer">
        <div className="cah-card__brand">
          <CahLogoIcon variant="black" size={16} />
          <span>CAH</span>
        </div>

        {hasBadges && (
          <div className="cah-card__badges">
            {card.draw > 0 && (
              <div className="cah-badge">
                <span>COMPRE</span>
                <span className="cah-badge__num">{card.draw}</span>
              </div>
            )}
            {card.pick > 1 && (
              <div className="cah-badge">
                <span>ESCOLHA</span>
                <span className="cah-badge__num">{card.pick}</span>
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
  winnerPoints = 1,
  animateFlip = false,
  animateDeal = false,
  stagger = 0,
  fanRot = 0,
  sizeClass = 'cah-card--size-table',
  draggable = false,
  isDragging = false,
  onDragStart,
  onDragEnd,
  onClick,
  blankValue = '',
  onBlankChange,
  mobileBlankDisplay = false,
}) {
  const lenClass = getOpticalTypeClass(card.isBlank ? blankValue || 'Carta em branco' : card.text);
  const classes = [
    'cah-card',
    'cah-card--white',
    sizeClass,
    interactive ? 'is-interactive' : '',
    selectedOrder > 0 ? 'is-selected' : '',
    isDragging ? 'is-dragging-card' : '',
    animateFlip ? 'anim-flip' : '',
    animateDeal ? 'anim-deal' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const customStyle = {
    '--stagger': stagger,
    '--fan-rot': `${fanRot}deg`,
  };

  return (
    <div
      className={classes}
      data-tilt="true"
      style={customStyle}
      draggable={draggable}
      onDragStart={draggable ? onDragStart : undefined}
      onDragEnd={draggable ? onDragEnd : undefined}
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
      {selectedOrder > 0 && <div className="cah-order-badge tabular">{selectedOrder}</div>}
      {isWinner && <div className="winner-stamp">Vencedora +{winnerPoints}</div>}

      <div className="cah-card__body">
        {card.isBlank && interactive && !mobileBlankDisplay ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <span className="blank-card-badge">Carta em Branco</span>
            <textarea
              className="blank-textarea"
              value={blankValue}
              onChange={(e) => onBlankChange?.(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              placeholder="Escreva sua resposta..."
              maxLength={120}
              rows={3}
            />
          </div>
        ) : card.isBlank && interactive ? (
          <>
            <span className="blank-card-badge">Carta em Branco</span>
            <div className={`cah-card__text ${lenClass}`}>{blankValue || 'Toque para escrever...'}</div>
          </>
        ) : (
          <div className={`cah-card__text ${lenClass}`}>{card.text}</div>
        )}
      </div>

      <div className="cah-card__footer">
        <div className="cah-card__brand">
          <CahLogoIcon variant="white" size={14} />
          <span>Cartas Contra a Humanidade</span>
        </div>
      </div>
    </div>
  );
}

export function FacedownCard({
  badge = null,
  sizeClass = 'cah-card--size-table',
  extraClass = '',
  style = undefined,
  onClick,
}) {
  return (
    <div
      className={`cah-card cah-card--back ${sizeClass} ${onClick ? 'is-interactive' : ''} ${extraClass}`}
      style={style}
      data-tilt={onClick ? 'true' : undefined}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      <div className="cah-card__body">
        <div className="cah-back__wordmark">
          Cartas
          <br />
          Contra a
          <br />
          Humanidade.
        </div>
      </div>
      <div className="cah-card__footer">
        <div className="cah-card__brand">
          <CahLogoIcon variant="white" size={14} />
        </div>
        {badge && <span className="cah-back__pill tabular">{badge}</span>}
      </div>
    </div>
  );
}
