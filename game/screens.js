// Title, pause, win and lose overlays. Buttons call the game's handlers; the pause overlay only
// ever opens from a real pointer-lock loss so Esc cannot trap the player.

export class Screens {
  constructor(handlers) {
    this.handlers = handlers;
    this.title = document.getElementById('screen-title');
    this.pause = document.getElementById('screen-pause');
    this.win = document.getElementById('screen-win');
    this.lose = document.getElementById('screen-lose');
    this.muteLabel = document.getElementById('mute-label');
    this.winTime = document.getElementById('win-time');
    this.winIntegrity = document.getElementById('win-integrity');
    this.winAnchors = document.getElementById('win-anchors');
    this.loseShards = document.getElementById('lose-shards');
    this.loseTime = document.getElementById('lose-time');
    this.loseAnchors = document.getElementById('lose-anchors');
    this.loseCode = document.getElementById('lose-code');
    this.loseCopy = document.getElementById('lose-copy');
    this.bind();
  }

  bind() {
    document.getElementById('btn-start').addEventListener('click', () => this.handlers.start?.());
    document.getElementById('btn-resume').addEventListener('click', () => this.handlers.resume?.());
    document.getElementById('btn-restart').addEventListener('click', () => this.handlers.restart?.());
    document.getElementById('btn-pause-title').addEventListener('click', () => this.handlers.title?.());
    document.getElementById('btn-mute').addEventListener('click', () => this.handlers.mute?.());
    document.getElementById('btn-win-restart').addEventListener('click', () => this.handlers.restart?.());
    document.getElementById('btn-win-title').addEventListener('click', () => this.handlers.title?.());
    document.getElementById('btn-lose-restart').addEventListener('click', () => this.handlers.restart?.());
    document.getElementById('btn-lose-title').addEventListener('click', () => this.handlers.title?.());
  }

  hideAll() {
    this.title.classList.add('hidden');
    this.pause.classList.add('hidden');
    this.win.classList.add('hidden');
    this.lose.classList.add('hidden');
  }

  showTitle() {
    this.hideAll();
    this.title.classList.remove('hidden');
  }

  showPlaying() {
    this.hideAll();
  }

  showPause() {
    this.pause.classList.remove('hidden');
  }

  hidePause() {
    this.pause.classList.add('hidden');
  }

  showWin(stats) {
    this.hideAll();
    this.winTime.textContent = stats.time;
    this.winIntegrity.textContent = `${stats.integrity}%`;
    this.winAnchors.textContent = String(stats.anchors);
    this.win.classList.remove('hidden');
  }

  showLose(stats) {
    this.hideAll();
    this.loseShards.textContent = `${stats.shards} / 12`;
    this.loseTime.textContent = stats.time;
    this.loseAnchors.textContent = String(stats.anchors);
    this.loseCode.textContent = stats.code;
    this.loseCopy.textContent = stats.copy;
    this.lose.classList.remove('hidden');
  }

  setMuted(muted) {
    this.muteLabel.textContent = `MUTE: ${muted ? 'ON' : 'OFF'}`;
  }
}
