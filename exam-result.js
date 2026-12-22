(() => {
  const $ = id => document.getElementById(id);
  const form = $('lookup');
  const message = $('msg');
  const preview = $('preview');
  const login = $('resultLogin');
  const mode = $('resultMode');
  const submit = form.querySelector('button[type="submit"]');
  const rollNumber = $('rn');
  const studentName = $('studentName');
  const fatherName = $('fatherName');
  let byName = false;
  let downloadUrl = '';

  function element(tag, content, parent) {
    const node = document.createElement(tag);
    if (content != null) node.textContent = content;
    if (parent) parent.append(node);
    return node;
  }

  function clearResult() {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    downloadUrl = '';
    preview.hidden = true;
    preview.replaceChildren();
  }

  function show(result) {
    element('h2', result.exam || 'Your result', preview);
    const heading = element('h3', result.studentName, preview);
    heading.tabIndex = -1;
    const details = element('dl', null, preview);
    details.className = 'result-mark-details';
    const fields = {
      'Roll Code': result.rollCode, 'Roll Number': result.rollNumber, 'Class': result.className,
      'School': result.school, 'Total': `${result.total}/${result.full}`, 'Percentage': `${result.percentage}%`,
      'Result': result.division,
    };
    for (const [label, value] of Object.entries(fields)) {
      if (value == null || value === '') continue;
      const pair = element('div', null, details);
      element('dt', label, pair);
      element('dd', value, pair);
    }

    const wrapper = element('div', null, preview);
    wrapper.className = 'result-marks-table';
    wrapper.tabIndex = 0;
    wrapper.setAttribute('aria-label', 'Subject marks');
    const table = element('table', null, wrapper);
    const headers = element('tr', null, element('thead', null, table));
    for (const label of ['Subject', 'Full', 'Pass', 'Theory / objective', 'Practical', 'Total']) {
      element('th', label, headers).scope = 'col';
    }
    const scores = element('tbody', null, table);
    for (const subject of result.subjects) {
      const row = element('tr', null, scores);
      element('th', subject.name, row).scope = 'row';
      for (const value of [subject.full, subject.pass, subject.theory, subject.practical, subject.total]) {
        element('td', value ?? '—', row);
      }
    }

    const status = element('p', null, preview);
    status.setAttribute('role', 'status');
    status.className = 'result-download-status';
    const actions = element('div', null, preview);
    actions.className = 'result-actions';
    const prepare = element('button', 'Prepare PDF', actions);
    prepare.type = 'button';
    prepare.className = 'primary';
    const print = element('button', 'Print / Save as PDF', actions);
    print.type = 'button';
    print.className = 'secondary';
    print.onclick = () => window.print();
    prepare.onclick = async () => {
      prepare.disabled = true;
      status.textContent = 'Preparing PDF…';
      try {
        const file = await window.SVSPResult.makeFile(result);
        if (!prepare.isConnected) return;
        downloadUrl = URL.createObjectURL(file.blob);
        const link = element('a', 'Download Result PDF');
        link.className = 'primary';
        link.href = downloadUrl;
        link.download = file.filename;
        prepare.replaceWith(link);
        status.textContent = 'PDF ready.';
        link.focus();
      } catch {
        status.textContent = 'PDF could not be prepared. Try again or use Print / Save as PDF.';
        prepare.disabled = false;
      }
    };
    preview.hidden = false;
    heading.focus({ preventScroll: true });
    preview.scrollIntoView({block: 'start'});
  }

  mode.onclick = () => {
    byName = !byName;
    mode.textContent = byName ? 'Use Roll Number' : 'Forgot Roll Number?';
    mode.setAttribute('aria-expanded', String(byName));
    $('rollNumberField').hidden = byName;
    $('recoveryFields').hidden = !byName;
    rollNumber.disabled = byName;
    studentName.disabled = fatherName.disabled = !byName;
    studentName.required = fatherName.required = byName;
    login.hidden = true;
    message.textContent = '';
    clearResult();
    ($('rc').value.trim() ? (byName ? studentName : rollNumber) : $('rc')).focus();
  };

  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = mode.disabled = true;
    login.hidden = true;
    clearResult();
    message.textContent = 'रिज़ल्ट खोज रहे हैं…';
    const rollCode = $('rc').value.trim();
    const data = byName ? {
      mode: 'forgot-roll',
      rollCode,
      studentName: studentName.value.trim(),
      fatherName: fatherName.value.trim(),
    } : {rollCode, rollNumber: rollNumber.value.trim()};
    let timer;
    try {
      const response = await Promise.race([
        window.skApi('/api/results', data),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('कनेक्शन में देर हो रही है। फिर से कोशिश करें।')), 18000); }),
      ]);
      if (response.status === 401) {
        login.hidden = false;
        message.textContent = 'रिज़ल्ट देखने के लिए अपने छात्र खाते से लॉग इन करें।';
      } else if (response.status === 403) {
        message.textContent = 'इस खाते से रिज़ल्ट नहीं खुल रहा है। अपने शिक्षक से संपर्क करें।';
      } else if (!response.ok || !Array.isArray(response.result?.subjects)) {
        message.textContent = response.status === 0 ? 'इंटरनेट कनेक्शन जाँचें और फिर कोशिश करें।'
          : response.status === 404 ? (byName
            ? 'रोल कोड और दोनों नामों की स्पेलिंग जाँचें। रिज़ल्ट फिर भी न मिले तो शिक्षक से संपर्क करें।'
            : 'रोल कोड और रोल नंबर जाँचें। हो सकता है रिज़ल्ट अभी जारी न हुआ हो।')
          : response.error || 'रिज़ल्ट अभी नहीं खुल रहा है। फिर से कोशिश करें।';
      } else {
        show(response.result);
        message.textContent = 'रिज़ल्ट मिल गया।';
      }
    } catch (error) {
      clearResult();
      message.textContent = error.message || 'रिज़ल्ट अभी नहीं खुल रहा है। फिर से कोशिश करें।';
    } finally {
      clearTimeout(timer);
      submit.disabled = mode.disabled = false;
    }
  };
})();
