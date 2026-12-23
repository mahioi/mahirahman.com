// Lane-change demo. Thresholds are placeholders for illustration.
{
  const $ = id => document.getElementById(id);
  const CAR_FRONT = 480; // where the other car's nose sits at 0 m
  const PX_PER_M = 6.5;

  const classify = (dist, closing) => {
    const secs = closing > 0 ? dist / closing : Infinity;
    if (dist < 6) return ['unsafe', 'It’s right next to me.'];
    if (secs === Infinity) return ['safe', 'It isn’t catching up.'];
    const state = secs < 2.5 ? 'unsafe' : secs < 5 ? 'caution' : 'safe';
    return [state, `It reaches me in ${secs.toFixed(1)} seconds.`];
  };

  const update = () => {
    const dist = +$('dist').value;
    const closing = +$('speed').value;
    const [state, why] = classify(dist, closing);
    const x = CAR_FRONT - dist * PX_PER_M;
    $('demo').dataset.state = state;
    $('label').textContent = state[0].toUpperCase() + state.slice(1);
    $('why').textContent = why;
    $('distOut').textContent = `${dist} m`;
    $('speedOut').textContent = `${closing} m/s`;
    $('other').setAttribute('transform', `translate(${x} 0)`);
    $('gapLine').setAttribute('x1', x);
  };

  $('dist').addEventListener('input', update);
  $('speed').addEventListener('input', update);
  update();
}
