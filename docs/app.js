document.querySelectorAll("[data-tabs]").forEach((box) => {
  const btns = box.querySelectorAll(".tabs button"), panels = box.querySelectorAll(".panel");
  btns.forEach((b, i) => b.addEventListener("click", () => {
    btns.forEach((x, j) => { x.setAttribute("aria-selected", i === j); panels[j].classList.toggle("on", i === j); });
  }));
});
document.querySelectorAll("pre").forEach((pre) => {
  const b = document.createElement("button"); b.className = "copy"; b.textContent = "Copy";
  b.addEventListener("click", async () => { await navigator.clipboard.writeText(pre.innerText.replace(/\nCopy$/, "")); b.textContent = "Copied"; setTimeout(() => (b.textContent = "Copy"), 1400); });
  pre.appendChild(b);
});
