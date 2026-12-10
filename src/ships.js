(function () {
  const ns = (window.AxisInvaders = window.AxisInvaders || {});

  // Selectable ships. Each one is a different way to shoot, with about the same
  // damage per second against a big target when every shot lands (~4 HP/s), so
  // no ship is simply better (DoDonPachi / Touhou ship types; Boghog's
  // "Bullet hell shmup 101": keep raw DPS within ~10%, give identity through
  // coverage, speed and range).
  //  - sens:           touch steering: ship travel per finger travel (x base)
  //  - speed:          keyboard movement in px/s
  //  - cooldownMax:    seconds between volleys
  //  - bulletSpeedMul: multiplier on bullet travel speed
  //  - maxVolleys:     volleys allowed on screen at once. A new volley waits
  //                    for an old one to land or leave, so firing from closer
  //                    (shots land sooner) fires more often (Galaga's shot cap).
  //  - volley:         the shots of one volley: dx = offset from the ship's
  //                    centre, vx = sideways speed, dmg = damage to a boss
  //                    (regular enemies fall to any shot).
  //
  //  BS:   twin shot opening slightly. Forgiving. 2 x 0.5 x 4.0/s  = 4.0 HP/s
  //  PC:   one fast, strong needle. Must aim.     1 x 0.9 x 4.2/s  = 3.75 HP/s
  //  ARTY: fan of 3. All 3 land only up close.    3 x 0.4 x 3.3/s  = 4.0 HP/s
  // Measured on a 600x1300 phone field, ship under the Cage boss (HP/s):
  //   still boss, ship at the bottom / at the top of its band:
  //     BS 3.5 / 3.75 · PC 3.6 / 3.6 · ARTY ~1-2 / 3.6
  //   grid of stage 1 cleared while sweeping: BS 15 s, PC 27 s, ARTY 13 s.
  const defs = {
    BS: {
      id: 'BS', name: 'BS', desc: 'Tiro duplo',
      sens: 1.0, speed: 320, cooldownMax: 0.25, bulletSpeedMul: 1.1, maxVolleys: 5,
      volley: [{ dx: -10, vx: -25, dmg: 0.5 }, { dx: 10, vx: 25, dmg: 0.5 }]
    },
    PC: {
      id: 'PC', name: 'PC', desc: 'Tiro forte',
      sens: 1.15, speed: 400, cooldownMax: 0.24, bulletSpeedMul: 1.3, maxVolleys: 5,
      volley: [{ dx: 0, vx: 0, dmg: 0.9 }]
    },
    ARTY: {
      id: 'ARTY', name: 'ARTY', desc: 'Leque de 3',
      sens: 0.85, speed: 250, cooldownMax: 0.3, bulletSpeedMul: 0.9, maxVolleys: 5,
      volley: [{ dx: -8, vx: -60, dmg: 0.4 }, { dx: 0, vx: 0, dmg: 0.4 }, { dx: 8, vx: 60, dmg: 0.4 }]
    }
  };

  const order = ['BS', 'PC', 'ARTY'];

  // Selection-screen bars, 0..1 against the best ship in each:
  //  speed = steering sensitivity, power = damage of one shot,
  //  area = how wide a volley spreads.
  function spread(def) {
    let lo = 0, hi = 0;
    for (const s of def.volley) { lo = Math.min(lo, s.dx + s.vx); hi = Math.max(hi, s.dx + s.vx); }
    return hi - lo + 20;
  }
  function statBars() {
    const max = (f) => Math.max(...order.map(k => f(defs[k])));
    const sMax = max(d => d.sens);
    const pMax = max(d => d.volley[0].dmg);
    const aMax = max(spread), aMin = Math.min(...order.map(k => spread(defs[k])));
    const out = {};
    for (const k of order) {
      const d = defs[k];
      const a = aMax === aMin ? 1 : (spread(d) - aMin) / (aMax - aMin);
      out[k] = { speed: d.sens / sMax, power: d.volley[0].dmg / pMax, area: 0.25 + 0.75 * a };
    }
    return out;
  }

  // Bullets of one volley fired from (x, y): [{ x, y, vx, vy, dmg }].
  function volley(def, x, y, vy) {
    return def.volley.map(s => ({ x: x + s.dx, y, vx: s.vx, vy, dmg: s.dmg }));
  }

  ns.ships = { defs, order, statBars, volley, DEFAULT: 'BS' };
})();
