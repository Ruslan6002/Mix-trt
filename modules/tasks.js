
function addTask() {
  if (!$("task").value.trim()) return;
  s.tasks.push({
    name: $("task").value,
    outletId:$("taskShop")?.value ? s.clients[+$("taskShop").value]?.localId : undefined,
    shop:
      $("taskShop")?.value !== "" && s.clients[+$("taskShop")?.value]
        ? routeKey({
            name: s.clients[+$("taskShop").value].a,
            address: s.clients[+$("taskShop").value].b,
          })
        : "",
    boss: $("boss").value,
    due: $("due").value,
    priority: $("priority").value,
    done: false,
  });
  save();
  render();
}

function toggle(i) {
  s.tasks[i].done = !s.tasks[i].done;
  s.tasks[i].completedAt = s.tasks[i].done ? new Date().toISOString() : null;
  s.tasks[i].history = [
    ...(s.tasks[i].history || []),
    { at: new Date().toISOString(), done: s.tasks[i].done },
  ];
  save();
  render();
}

function del(k, i) {
  if (confirm("Удалить запись?")) {
    s[k]=s[k].filter((_,index)=>index!==i);
    save();
    render();
  }
}

function addRow(k) {
  if (!$("a").value.trim()) return;
  s[k]=[...s[k]];
  s[k].push({
    a: $("a").value,
    b: $("b").value,
    date: new Date().toLocaleDateString("ru-RU"),
  });
  if(k==="clients")s=routeIdentities(s);
  save();
  render();
}
