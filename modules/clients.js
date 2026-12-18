function clientRows(q) {
  return (
    s.clients
      .map((r, i) => ({ r, i }))
      .filter(({ r }) =>
        (r.a + " " + r.b).toLowerCase().includes(q.toLowerCase()),
      )
      .map(
        ({ r, i }) =>
          '<div class="task"><b>' +
          esc(r.a) +
          "</b><br>" +
          esc(r.b) +
          '<br><button onclick="del(\'clients\',' +
          i +
          ')">Удалить</button></div>',
      )
      .join("") || "Нет записей"
  );
}

function filterClients(q) {
  $("clientlist").innerHTML = clientRows(q);
}
