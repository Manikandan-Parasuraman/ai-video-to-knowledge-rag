const videoUrl = window.location.href;

const box = document.createElement('div');
box.innerHTML = `<input id="q"><button onclick="ask()">Ask</button>`;
document.body.appendChild(box);