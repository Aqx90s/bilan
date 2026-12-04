// بيلان — the mark IS the dealer compass (التقسيمة). From the owner's sketch refs/logo-sketch-5.
// Four equal playing cards (1:1.4) lie on the sides of a TALL rhombus; they touch at its points, and their inner
// edges draw the carreau ♦ (negative space). Opposite cards = same team (green / gold).
// Outer corner spaces are empty at rest. The dealer is shown by ONE red ♦ (same proportions as the carreau) in the
// corner space on the dealer's side, long axis pointing outward. Deal passes to the right: bottom → right → top → left.
const ORDER=['bottom','right','top','left'];
const SEAT_NAME={bottom:'أنت',right:'على يمينك',top:'المقابل',left:'على يسارك'};
const nextSeat=s=>ORDER[(ORDER.indexOf(s)+1)%4];
const RATIO=.72;           // carreau width / height (tan of the side tilt ≈ 36°)

// tip: shape at the top/bottom points — 'flat' (♦ lying across, fits the 108° notch), 'kite' (follows the notch, pointed
// outward), 'tall' (♦ standing, long axis outward). Left/right always get the ♦, which fits their notch exactly.
function markGeo(ratio=RATIO,g=.08,d=.05){
  // d: each card runs a hair past the rhombus points so neighbours overlap there (no pinch, no background specks)
  const b=ratio, V={top:[0,-1],right:[b,0],bottom:[0,1],left:[-b,0]}, L=Math.hypot(1,b), w=L/1.4;
  const add=(p,q,k=1)=>[p[0]+q[0]*k,p[1]+q[1]*k];
  const cards=[['top','right','B'],['right','bottom','A'],['bottom','left','B'],['left','top','A']].map(([p,q,team])=>{
    const P=V[p],Q=V[q],u=[(Q[0]-P[0])/L,(Q[1]-P[1])/L],n=[u[1],-u[0]], P0=add(P,u,-d), Q0=add(Q,u,d);
    return {team,p,q,u,n,pts:[P0,Q0,add(Q0,n,w),add(P0,n,w)]}; });
  const out={top:[0,-1],right:[1,0],bottom:[0,1],left:[-1,0]}, e=.62*w;
  // corner space at point s: between the end face of the card ending there (c1) and the start face of the next (c2).
  // A = where the two faces, each moved g into the space, cross → every shape below keeps the same gap g.
  const apex=s=>{ const c1=cards.find(c=>c.q===s), c2=cards.find(c=>c.p===s);
    const p1=add(V[s],c1.u,d+g), p2=add(V[s],c2.u,-(d+g)), n1=c1.n, n2=c2.n;
    const det=n1[0]*(-n2[1])+n1[1]*n2[0], t=((p2[0]-p1[0])*(-n2[1])+(p2[1]-p1[1])*n2[0])/det;
    return {A:add(p1,n1,t),n1,n2}; };
  const ind=(s,tip='kite',lift=0)=>{
    const {A,n1,n2}=apex(s), o=out[s], side=s==='left'||s==='right';
    if(tip==='flat'||(side&&tip!=='lift')){ const W1=add(A,n1,e),W2=add(A,n2,e); return [A,W1,add(W1,n2,e),W2]; }
    if(tip==='kite'){ const W1=add(A,n1,e),W2=add(A,n2,e), M=[(W1[0]+W2[0])/2,(W1[1]+W2[1])/2], hw=Math.hypot(W1[0]-M[0],W1[1]-M[1]);
      return [A,W1,add(M,o,hw/Math.tan(Math.atan(ratio))),W2]; }
    // 'tall': the side ♦ standing up at its inner point A. 'lift': that same ♦ in all four places, pushed out by `lift`.
    const sd=ind('right','flat'), hw=Math.abs(sd[1][1]-sd[3][1])/2, hl=hw/ratio, tt=[-o[1],o[0]];
    const A2=tip==='lift'?add(V[s],o,lift+ (apex('right').A[0]-V.right[0])):A, C=add(A2,o,hl);
    return [A2,add(C,tt,hw),add(A2,o,2*hl),add(C,tt,-hw)]; };
  const all=cards.flatMap(c=>c.pts).concat(['top','bottom'].flatMap(s=>ind(s,'lift',.2))), ys=all.map(p=>p[1]);
  const S=480/(Math.max(...ys)-Math.min(...ys)), m=p=>`${(256+p[0]*S).toFixed(2)} ${(256+p[1]*S).toFixed(2)}`;
  return {V,cards,ind,m,S,w,d};
}
// polygon with per-corner radius (r in output units)
function rpath(pts,m,S,rs){ let d='';
  pts.forEach((p,i)=>{ const r=(rs[i]||0)/S, a=pts[(i+pts.length-1)%pts.length], c=pts[(i+1)%pts.length];
    const ua=[a[0]-p[0],a[1]-p[1]], uc=[c[0]-p[0],c[1]-p[1]], la=Math.hypot(...ua), lc=Math.hypot(...uc);
    const p1=[p[0]+ua[0]/la*r,p[1]+ua[1]/la*r], p2=[p[0]+uc[0]/lc*r,p[1]+uc[1]/lc*r];
    d+=(i?'L':'M')+m(p1)+(r?'Q'+m(p)+' '+m(p2):''); }); return d+'Z'; }

// opts: ind 'fill'|'line', gap true|false, hole (colour to fill the inner ♦, e.g. a state highlight), a/b/red colours,
// k = {seat: 0..1} indicator opacities (for stills part-way through a step)
function markSVG(size,opts={}){
  const px=512/size, G=markGeo(opts.ratio||RATIO, Math.max(10,1.25*px)/115, opts.legacy?0:1.5*px/115),   // gap ≈10 units (≥1.25 px); overlap ≥1.5 px
        A=opts.a||'var(--tA)', B=opts.b||'var(--tB)', red=opts.red||'var(--red)', S=G.S, r=.08*G.w*S;
  const cards=G.cards.map(c=>`<path d="${rpath(c.pts,G.m,S,[0,0,r,r])}" fill="${c.team==='A'?A:B}"/>`).join('');
  // hole drawn UNDER the cards with a thin bleed (hidden by the overlapping card ends), so no background hairline shows
  const hole=opts.hole?`<path d="M${['top','right','bottom','left'].map(s=>G.m(G.V[s])).join('L')}Z" fill="${opts.hole}" stroke="${opts.hole}" stroke-width="${(2*G.d*S).toFixed(1)}" stroke-linejoin="round"/>`:'';
  const line=opts.ind==='line', sw=size<40?28:18;
  const inds=ORDER.map(s=>{ const k=opts.k?.[s]??(s===opts.dealer?1:0), P=G.ind(s,opts.tip||'kite',opts.lift||0), o={top:[0,-1],right:[1,0],bottom:[0,1],left:[-1,0]}[s], sl=k?0:-26;
    const pts=line?shrink(P,sw/2/S):P;
    return `<path class="ind" data-seat="${s}" d="${rpath(pts,G.m,S,[2,2,2,2])}" fill="${line?'none':red}" stroke="${line?red:'none'}" stroke-width="${sw}" stroke-linejoin="round" data-o="${o}" style="opacity:${k};transform:translate(${o[0]*sl}px,${o[1]*sl}px)"/>`; }).join('');
  return `<svg class="compass" width="${size}" height="${size}" viewBox="0 0 512 512" role="img" aria-label="${opts.dealer?'يقسم: '+SEAT_NAME[opts.dealer]:'بيلان'}">${opts.legacy?cards+hole.replace(/ stroke="[^"]*" stroke-width="[^"]*"/,''):hole+cards}${inds}</svg>`;  // legacy = round-6 build, kept only for the before/after sheet
}
// inset a convex polygon by d (so an outline stays inside the same ♦)
function shrink(P,d){ const c=[0,1].map(j=>P.reduce((s,p)=>s+p[j],0)/P.length);
  const r=Math.min(...P.map((p,i)=>{ const q=P[(i+1)%P.length], ex=q[0]-p[0], ey=q[1]-p[1], l=Math.hypot(ex,ey); return Math.abs((c[0]-p[0])*ey-(c[1]-p[1])*ex)/l; }));
  const k=1-d/r; return P.map(p=>[c[0]+(p[0]-c[0])*k,c[1]+(p[1]-c[1])*k]); }

// dealer compass. opts.from/opts.to/opts.p = a still part-way through a step (crossfade).
function compass(size,dealer,opts={}){
  if(opts.from&&opts.p!=null) return markSVG(size,{...opts,dealer:opts.to,k:{[opts.from]:1-opts.p,[opts.to]:opts.p}});
  return markSVG(size,{...opts,dealer});
}
// one step in place: CSS transition on .ind opacity (340ms ease-out; reduced motion = instant)
function stepCompass(svg,size,to){
  // the new ♦ slides out into place while the old one slides back in and fades (CSS transition on .ind)
  svg.querySelectorAll('.ind').forEach(n=>{ const on=n.dataset.seat===to, o=n.dataset.o.split(',').map(Number), sl=on?0:-26;
    n.style.opacity=on?1:0; n.style.transform=`translate(${o[0]*sl}px,${o[1]*sl}px)`; });
  svg.setAttribute('aria-label',`يقسم: ${SEAT_NAME[to]}`);
}
