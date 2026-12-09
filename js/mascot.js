// Персонаж-друг Лумик. Один SVG, анимации через классы в CSS.
// opts.pawR — что держит правая лапка (например, зубная щётка); opts.after — элементы поверх (пузыри, искры);
// opts.smile — рот «ровный → улыбка» для задания «Улыбнуться».
let n = 0;
export function mascotSVG(cls = '', opts = {}) {
  const id = 'm' + (n++);
  const mouth = opts.smile
    ? '<path class="mouth m-flat" d="M90 133 L110 133" fill="none" stroke="#251E4D" stroke-width="4.5" stroke-linecap="round"/>' +
      '<path class="mouth m-smile" d="M86 128 Q100 146 114 128" fill="none" stroke="#251E4D" stroke-width="4.5" stroke-linecap="round"/>'
    : '<path class="m-mouth" d="M90 130 Q100 140 110 130" fill="none" stroke="#251E4D" stroke-width="4.5" stroke-linecap="round"/>';
  return '<svg class="mascot ' + cls + '" viewBox="' + (opts.viewBox || '0 0 200 200') + '" aria-hidden="true">' +
    '<defs><radialGradient id="' + id + 'b" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".6" stop-color="#F3EDFF"/><stop offset="1" stop-color="#D9CBFA"/></radialGradient>' +
    '<radialGradient id="' + id + 'g" r=".5"><stop offset="0" stop-color="#C9B8FF" stop-opacity=".5"/><stop offset="1" stop-color="#C9B8FF" stop-opacity="0"/></radialGradient></defs>' +
    '<circle class="m-glow" cx="100" cy="112" r="98" fill="url(#' + id + 'g)"/>' +
    '<g class="m-body">' +
      '<g class="m-ear m-ear-l"><circle cx="58" cy="52" r="17" fill="#F1EAFF"/><circle cx="58" cy="52" r="9" fill="#F7B6CE"/></g>' +
      '<g class="m-ear m-ear-r"><circle cx="142" cy="52" r="17" fill="#F1EAFF"/><circle cx="142" cy="52" r="9" fill="#F7B6CE"/></g>' +
      '<g class="m-foot m-foot-l"><ellipse cx="74" cy="182" rx="22" ry="11" fill="#D3C3F7"/></g>' +
      '<g class="m-foot m-foot-r"><ellipse cx="126" cy="182" rx="22" ry="11" fill="#D3C3F7"/></g>' +
      '<circle cx="100" cy="112" r="74" fill="url(#' + id + 'b)"/>' +
      '<g class="m-eyes"><ellipse cx="74" cy="108" rx="15" ry="16" fill="#251E4D"/><ellipse cx="126" cy="108" rx="15" ry="16" fill="#251E4D"/>' +
        '<circle cx="79" cy="102" r="6" fill="#fff"/><circle cx="131" cy="102" r="6" fill="#fff"/>' +
        '<circle cx="69" cy="115" r="2.5" fill="#fff" opacity=".85"/><circle cx="121" cy="115" r="2.5" fill="#fff" opacity=".85"/></g>' +
      '<ellipse class="cheek" cx="54" cy="128" rx="11" ry="7" fill="#F7A9C6" opacity=".8"/><ellipse class="cheek" cx="146" cy="128" rx="11" ry="7" fill="#F7A9C6" opacity=".8"/>' +
      mouth +
    '</g>' +
    '<g class="m-paw m-paw-l"><ellipse cx="34" cy="146" rx="15" ry="11" fill="#E4D8FD" stroke="#CDBDF4" stroke-width="1.5"/></g>' +
    '<g class="m-paw m-paw-r">' + (opts.pawR || '') + '<ellipse cx="166" cy="146" rx="15" ry="11" fill="#E4D8FD" stroke="#CDBDF4" stroke-width="1.5"/></g>' +
    (opts.after || '') +
  '</svg>';
}
