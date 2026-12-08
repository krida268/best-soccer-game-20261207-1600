// Keyboard + mouse state for the human player. Produces one input frame per tick.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { x: 512, y: 320, down: false, clicked: false };

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if ([' ', 'tab', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
    mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (e) => { if (e.button === 0) { mouse.down = true; mouse.clicked = true; } });
  window.addEventListener('mouseup', () => { mouse.down = false; });

  const held = (...ks) => ks.some((k) => keys.has(k));
  const tapped = (...ks) => ks.some((k) => pressed.has(k));

  return {
    mouse,
    frame() {
      const moveX = (held('d', 'arrowright') ? 1 : 0) - (held('a', 'arrowleft') ? 1 : 0);
      const moveY = (held('s', 'arrowdown') ? 1 : 0) - (held('w', 'arrowup') ? 1 : 0);
      const f = {
        moveX, moveY,
        sprint: held('shift'),
        pass: tapped('j') || mouse.clicked,
        through: tapped('k'),
        shootHeld: held('l', ' '),
        switchPlayer: tapped('q', 'tab'),
        press: held('j'),
        tackle: tapped('k'),
        skill: tapped('e'),
        star: tapped('f'),
        shoot: mouse.clicked || tapped(' '),
        dive: tapped('a', 'arrowleft') ? -1 : tapped('d', 'arrowright') ? 1 : tapped('s', 'arrowdown') ? 0 : null,
        mentality: tapped('1') ? 0 : tapped('2') ? 1 : tapped('3') ? 2 : -1,
        pause: tapped('p'),
        restart: tapped('r'),
        mute: tapped('m'),
        aimX: mouse.x, aimY: mouse.y,
      };
      pressed.clear();
      mouse.clicked = false;
      return f;
    },
  };
}

export function emptyInput() {
  return {
    moveX: 0, moveY: 0, sprint: false, pass: false, through: false, shootHeld: false,
    switchPlayer: false, press: false, tackle: false, skill: false, star: false, shoot: false, dive: null,
    mentality: -1,
    pause: false, restart: false, mute: false, aimX: 0, aimY: 0,
  };
}
