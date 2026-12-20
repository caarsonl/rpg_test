export class ActivityFeedUi {
  constructor() {
    this.wrap = document.getElementById('activity-feed');
    this.listEl = document.getElementById('activity-list');
    this.toggleBtn = document.getElementById('activity-toggle');
    this.collapsed = window.innerWidth <= 820;
    this.entries = [];

    this._syncCollapse();
    this.toggleBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.collapsed = !this.collapsed;
      this._syncCollapse();
    });
  }

  _syncCollapse() {
    if (this.listEl) this.listEl.style.display = this.collapsed ? 'none' : 'flex';
    if (this.toggleBtn) this.toggleBtn.textContent = this.collapsed ? '+' : '−';
  }

  push(channel, message, color = '#d6e8d8') {
    const tagColors = {
      WORLD: '#ffe066',
      RUNNER: '#7ef5ff',
      LOOT: '#ffb84d',
      RIFT: '#df87ff',
      RAD: '#b8ff3d',
    };
    const tagCol = tagColors[channel] || '#9eff78';
    this.entries.push({ channel, tagCol, message, color });
    if (this.entries.length > 7) this.entries.shift();
    this._render();
  }

  _escapeHtml(str) {
    return String(str ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  _render() {
    if (!this.listEl) return;
    this.listEl.innerHTML = this.entries
      .map(
        (e) =>
          `<div class="act-line"><span class="act-tag" style="color:${e.tagCol}">[${this._escapeHtml(e.channel)}]</span> <span style="color:${e.color}">${this._escapeHtml(e.message)}</span></div>`,
      )
      .join('');
    this.listEl.scrollTop = this.listEl.scrollHeight;
  }
}
