// ORBITAL stub — replaced by full game in later commits.
const c = document.getElementById("game");
const ctx = c.getContext("2d");
function draw(){ c.width = innerWidth; c.height = innerHeight; ctx.fillStyle = "#05070f"; ctx.fillRect(0,0,c.width,c.height); ctx.fillStyle = "#e8f0ff"; ctx.font = "bold 48px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText("ORBITAL", c.width/2, c.height/2); }
draw(); addEventListener("resize", draw);
