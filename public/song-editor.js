function setupSongEditor(player, requestPlayback) {
  const dialog = document.querySelector('#song-editor');
  const form = dialog.querySelector('form');
  const fields = form.elements;
  const modes = {};
  const meterName = meter => `${meter.numerator}/${meter.denominator}`;
  const readouts = {
    style: document.querySelector('#scene-style'),
    bpm: document.querySelector('#scene-tempo'), meter: document.querySelector('#scene-meter'),
    key: document.querySelector('#scene-key'), scale: document.querySelector('#scene-scale')
  };

  for (const input of [fields.bpm, fields.slider]) {
    input.min = minBpm;
    input.max = maxBpm;
  }
  document.querySelector('#tempo-bounds').textContent = `${minBpm}–${maxBpm} BPM`;
  musicStyles.forEach(({ name }, index) => fields.namedItem('style').add(new Option(name, index)));
  scaleOptions.forEach(({ name }, index) => fields.scale.add(new Option(name, index)));

  function addChoice(name, index, text) {
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.className = 'visually-hidden';
    radio.name = name;
    radio.value = index;
    radio.id = `edit-${name}-${index}`;
    const label = document.createElement('label');
    label.htmlFor = radio.id;
    label.textContent = text;
    document.querySelector(`#${name}-choices`).append(radio, label);
    return label;
  }

  timeSignatures.forEach((meter, index) => {
    const label = addChoice('meter', index, meterName(meter));
    const beats = document.createElement('span');
    beats.setAttribute('aria-hidden', 'true');
    for (let step = 0; step < meter.numerator * 8 / meter.denominator; step++) {
      const mark = document.createElement('i');
      if (meter.pulses.includes(step)) mark.className = 'pulse';
      beats.append(mark);
    }
    label.append(beats);
  });

  // Keep chromatic tab/arrow order while laying out a single piano octave.
  let column = 1;
  const keys = names.map((name, index) => {
    const label = addChoice('key', index, name);
    const accidental = name.length > 1;
    label.style.gridColumn = `${column - Number(accidental)} / span 2`;
    if (accidental) label.className = 'accidental';
    else column += 2;
    return label;
  });

  function fixedChoices() {
    const fixed = {};
    for (const name of Object.keys(modes)) {
      if (isFixed(name)) fixed[name] = Number(fields.namedItem(name).value);
    }
    return fixed;
  }

  function preview() {
    // Let a pending style update the auto fields without replacing any
    // choices the listener pinned, even if a new song starts mid-edit.
    const defaults = player.previewSettings(fixedChoices());
    for (const name of Object.keys(modes)) {
      if (!isFixed(name)) fields.namedItem(name).value = defaults[name];
    }
    const scale = scaleOptions[fields.scale.value];
    keys.forEach((key, pitch) => {
      key.classList.toggle('in-scale', scale.notes.includes((pitch - fields.key.value + 12) % 12));
    });
    const slider = fields.slider;
    if (fields.bpm.validity.valid) slider.value = fields.bpm.value;
    slider.style.setProperty('--progress', `${100 * (slider.value - minBpm) / (maxBpm - minBpm)}%`);
  }

  function isFixed(name) {
    return modes[name].getAttribute('aria-pressed') === 'true';
  }

  function setMode(name, fixed) {
    const button = modes[name];
    button.setAttribute('aria-pressed', fixed);
    button.textContent = fixed ? 'Fixed' : 'Auto';
  }

  for (const group of form.querySelectorAll('fieldset')) {
    const name = group.dataset.setting;
    const button = document.createElement('button');
    modes[name] = button;
    button.type = 'button';
    button.className = 'setting-mode';
    button.setAttribute('aria-label', `Keep ${group.querySelector('legend').firstChild.textContent.trim()} fixed`);
    button.addEventListener('click', () => {
      setMode(name, !isFixed(name));
      preview();
    });
    group.querySelector('legend').after(button);
  }

  function refresh() {
    const settings = player.settings;
    const values = { ...settings.defaults, ...settings.fixed };
    readouts.style.textContent = musicStyles[values.style].name;
    readouts.bpm.textContent = values.bpm;
    readouts.meter.textContent = meterName(timeSignatures[values.meter]);
    readouts.key.textContent = names[values.key];
    readouts.scale.textContent = scaleOptions[values.scale].name;
    for (const [name, value] of Object.entries(readouts)) {
      value.parentElement.classList.toggle('fixed', name in settings.fixed);
    }
    if (dialog.open) preview();
    document.querySelector('#apply-song').textContent = player.hasScene ? 'Apply' : 'Apply & play';
  }

  function loadChoices(fixed) {
    for (const name of Object.keys(modes)) {
      if (name in fixed) fields.namedItem(name).value = fixed[name];
      setMode(name, name in fixed);
    }
    preview();
  }

  document.querySelector('#edit-song').addEventListener('click', () => {
    loadChoices(player.settings.fixed);
    dialog.showModal();
  });
  document.querySelector('#close-editor').addEventListener('click', () => dialog.close());
  document.querySelector('#all-auto').addEventListener('click', () => loadChoices({}));
  if (!('closedBy' in dialog)) {
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
  }

  form.addEventListener('input', event => {
    if (event.target === fields.slider) fields.bpm.value = fields.slider.value;
    setMode(event.target.closest('fieldset').dataset.setting, true);
    preview();
  });
  form.addEventListener('submit', event => {
    player.applySettings(fixedChoices());
    refresh();
    if (!player.hasScene) requestPlayback(event);
  });
  refresh();
  return refresh;
}
