function reveal() {
  const target = document.getElementById(location.hash.slice(1));
  if (target?.tagName === "DETAILS") target.open = true;
}
reveal();
addEventListener("hashchange", reveal);
