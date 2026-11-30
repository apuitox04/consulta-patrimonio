const labels = new Map([
  ['Carpinterias','Carpinterías'], ['Carpinteria','Carpinterías'],
  ['Boveda sala de entrada','Bóveda de la sala de entrada']
]);
export function systemOf(item) {
  const name = item?.record.system || item?.type || 'Sin clasificación';
  return labels.get(name) || name;
}

export class SystemLayers {
  constructor(panel, master, onChange) {
    this.panel = panel;
    this.onChange = onChange;
    this.inputs = new Map();
    this.hidden = new Set();
    this.master = master;
    master.onchange = () => {
      this.restore(master.checked ? [] : [...this.inputs.keys()]);
      this.onChange();
    };
  }

  populate(items) {
    this.panel.replaceChildren();
    this.inputs.clear();
    this.hidden.clear();
    const groups = new Map();
    for (const item of items) {
      const name = systemOf(item);
      groups.set(name, (groups.get(name) || 0) + 1);
    }
    for (const [name, count] of [...groups].sort((a,b) => a[0].localeCompare(b[0],'es'))) {
      const row = document.createElement('label');
      const input = document.createElement('input');
      const total = document.createElement('small');
      input.type = 'checkbox';
      input.checked = true;
      input.setAttribute('aria-label',name);
      input.onchange = () => {
        if (input.checked) this.hidden.delete(name);
        else this.hidden.add(name);
        this.syncMaster();
        this.onChange();
      };
      total.textContent = count;
      this.inputs.set(name, input);
      row.append(input, document.createTextNode(name), total);
      this.panel.append(row);
    }
    this.syncMaster();
  }

  syncMaster() {
    this.master.checked = this.inputs.size > 0 && this.hidden.size === 0;
    this.master.indeterminate = this.hidden.size > 0 && this.hidden.size < this.inputs.size;
  }

  restore(names) {
    const saved = new Set(Array.isArray(names) ? names : []);
    this.hidden.clear();
    for (const [name, input] of this.inputs) {
      input.checked = !saved.has(name);
      if (!input.checked) this.hidden.add(name);
    }
    this.syncMaster();
  }
}

