let rawItems = [];
let sortedItems = [];
let capacity = 0;
let bestV = 0;
let bestPath = [];
let steps = [];
let currentStepIdx = -1;
let autoInterval = null;

// Quản lý Zoom & Pan
let zoomScale = 1;
let panX = 0;
let panY = 0;
let isDragging = false;
let startX, startY;

document.addEventListener('DOMContentLoaded', () => {
    loadSample();
    setupEvents();
    setupZoomPan();
});

function setupEvents() {
    document.getElementById('btn-add').onclick = () => addItem();
    document.getElementById('btn-sample').onclick = loadSample;
    document.getElementById('btn-clear').onclick = () => { 
        document.getElementById('item-list').innerHTML = ''; 
        resetSim(); 
    };
    document.getElementById('btn-start').onclick = startLogic;
    document.getElementById('btn-next').onclick = nextStep;
    document.getElementById('btn-prev').onclick = prevStep;
    document.getElementById('btn-auto').onclick = toggleAuto;
    document.getElementById('btn-reset').onclick = () => {
        resetSim();
        currentStepIdx = -1;
        nextStep();
    };

    window.addEventListener('resize', () => {
        if (currentStepIdx >= 0) drawLines(steps.slice(0, currentStepIdx + 1));
    });
}

function setupZoomPan() {
    const viewport = document.getElementById('tree-viewport');
    const canvas = document.getElementById('tree-canvas');

    const updateTransform = () => {
        canvas.style.transform = `translate(${panX}px, ${panY}px) scale(${zoomScale})`;
        document.getElementById('zoom-level-text').innerText = `${Math.round(zoomScale * 100)}%`;
    };

    // Zoom Buttons
    document.getElementById('btn-zoom-in').onclick = () => {
        zoomScale = Math.min(zoomScale + 0.15, 2.5);
        updateTransform();
    };
    document.getElementById('btn-zoom-out').onclick = () => {
        zoomScale = Math.max(zoomScale - 0.15, 0.3);
        updateTransform();
    };
    document.getElementById('btn-zoom-reset').onclick = () => {
        zoomScale = 1;
        panX = 0;
        panY = 0;
        updateTransform();
    };
    document.getElementById('btn-fit-view').onclick = fitView;

    // Mouse Wheel Zoom
    viewport.addEventListener('wheel', (e) => {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -0.1 : 0.1;
        zoomScale = Math.min(Math.max(zoomScale + delta, 0.3), 2.5);
        updateTransform();
    }, { passive: false });

    // Drag & Pan
    viewport.addEventListener('mousedown', (e) => {
        if (e.target.closest('.node')) return; // Bấm vào node không kích hoạt kéo màn hình
        isDragging = true;
        startX = e.clientX - panX;
        startY = e.clientY - panY;
        viewport.style.cursor = 'grabbing';
    });

    window.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        panX = e.clientX - startX;
        panY = e.clientY - startY;
        updateTransform();
    });

    window.addEventListener('mouseup', () => {
        isDragging = false;
        if (viewport) viewport.style.cursor = 'grab';
    });
}

function fitView() {
    const viewport = document.getElementById('tree-viewport');
    const nodes = document.getElementById('tree-nodes');
    if (!nodes || nodes.children.length === 0) return;

    const vWidth = viewport.clientWidth;
    const nWidth = nodes.scrollWidth;

    if (nWidth > 0) {
        zoomScale = Math.min(Math.max((vWidth - 80) / nWidth, 0.4), 1);
        panX = 20;
        panY = 20;
        document.getElementById('tree-canvas').style.transform = `translate(${panX}px, ${panY}px) scale(${zoomScale})`;
        document.getElementById('zoom-level-text').innerText = `${Math.round(zoomScale * 100)}%`;
    }
}

function addItem(name = '', w = '', v = '') {
    const list = document.getElementById('item-list');
    const row = document.createElement('tr');
    const idx = list.rows.length + 1;
    row.innerHTML = `
        <td>${idx}</td>
        <td><input type="text" class="in-name" value="${name || 'Vật ' + idx}"></td>
        <td><input type="number" class="in-w" value="${w}" min="1"></td>
        <td><input type="number" class="in-v" value="${v}" min="0"></td>
        <td class="unit-p">0</td>
        <td><button class="btn btn-danger btn-sm" onclick="this.closest('tr').remove(); updateIndices();">✕</button></td>
    `;
    list.appendChild(row);

    const updateUnit = () => {
        const ww = parseFloat(row.querySelector('.in-w').value) || 0;
        const vv = parseFloat(row.querySelector('.in-v').value) || 0;
        row.querySelector('.unit-p').innerText = ww > 0 ? (vv / ww).toFixed(2) : '0';
    };

    row.querySelectorAll('input').forEach(i => i.addEventListener('input', updateUnit));
    updateUnit();
}

function updateIndices() {
    document.querySelectorAll('#item-list tr').forEach((tr, i) => {
        tr.cells[0].innerText = i + 1;
    });
}

function loadSample() {
    document.getElementById('item-list').innerHTML = '';
    document.getElementById('capacity').value = 14;
    addItem("Vật 1", 5, 30);
    addItem("Vật 2", 2, 14);
    addItem("Vật 3", 7, 42);
    addItem("Vật 4", 4, 20);
}

function startLogic() {
    rawItems = [];
    document.querySelectorAll('#item-list tr').forEach(tr => {
        const name = tr.querySelector('.in-name').value.trim();
        const w = parseFloat(tr.querySelector('.in-w').value);
        const v = parseFloat(tr.querySelector('.in-v').value);
        if (name && !isNaN(w) && !isNaN(v) && w > 0) {
            rawItems.push({ name, w, v, up: v / w });
        }
    });

    capacity = parseFloat(document.getElementById('capacity').value);
    if (!rawItems.length || isNaN(capacity) || capacity <= 0) {
        return alert("Vui lòng nhập đầy đủ sức chứa và danh sách vật phẩm hợp lệ!");
    }

    // Sắp xếp đơn giá giảm dần
    sortedItems = [...rawItems].sort((a, b) => b.up - a.up);
    renderSortedTable();

    steps = [];
    bestV = 0;
    bestPath = [];
    runBnB();

    document.querySelectorAll('.hidden').forEach(e => e.classList.remove('hidden'));
    currentStepIdx = -1;
    resetSim();
    nextStep();
    setTimeout(fitView, 100);
}

function renderSortedTable() {
    let h = `<table><thead><tr><th>Thứ tự xét</th><th>Tên vật</th><th>Khối lượng (w)</th><th>Giá trị (v)</th><th>Đơn giá (v/w)</th></tr></thead><tbody>`;
    sortedItems.forEach((it, i) => {
        h += `<tr><td>${i + 1}</td><td><b>${it.name}</b></td><td>${it.w}</td><td>${it.v}</td><td>${it.up.toFixed(2)}</td></tr>`;
    });
    document.getElementById('sorted-display').innerHTML = h + `</tbody></table>`;
}

function getUB(node, n, cap, items) {
    if (node.w > cap) return 0;
    let ub = node.v;
    let totalW = node.w;
    let j = node.lvl + 1;

    while (j < n && totalW + items[j].w <= cap) {
        totalW += items[j].w;
        ub += items[j].v;
        j++;
    }
    if (j < n) {
        ub += (cap - totalW) * items[j].up;
    }
    return ub;
}

function runBnB() {
    const n = sortedItems.length;
    let counter = 0;
    let root = { 
        id: counter++, 
        lvl: -1, 
        v: 0, 
        w: 0, 
        ub: 0, 
        path: [], 
        pId: null, 
        type: 'ROOT',
        state: 'active'
    };
    root.ub = getUB(root, n, capacity, sortedItems);

    let queue = [root];

    while (queue.length > 0) {
        let u = queue.shift();
        steps.push(u);

        if (u.state === 'pruned' || u.lvl >= n - 1) continue;
        let nextLvl = u.lvl + 1;

        // Nhánh CHỌN
        let v1 = {
            id: counter++,
            pId: u.id,
            lvl: nextLvl,
            w: u.w + sortedItems[nextLvl].w,
            v: u.v + sortedItems[nextLvl].v,
            path: [...u.path, sortedItems[nextLvl].name],
            type: 'PICK'
        };

        if (v1.w <= capacity) {
            v1.ub = getUB(v1, n, capacity, sortedItems);
            if (v1.v > bestV) {
                bestV = v1.v;
                bestPath = v1.path;
            }
            if (v1.ub > bestV) {
                v1.state = 'active';
                queue.push(v1);
            } else {
                v1.state = 'pruned';
                v1.msg = `UB (${v1.ub.toFixed(1)}) ≤ Best (${bestV})`;
                queue.push(v1);
            }
        } else {
            v1.ub = 0;
            v1.state = 'pruned';
            v1.msg = `Quá tải (W=${v1.w} > ${capacity})`;
            queue.push(v1);
        }

        // Nhánh BỎ
        let v2 = {
            id: counter++,
            pId: u.id,
            lvl: nextLvl,
            w: u.w,
            v: u.v,
            path: [...u.path],
            type: 'SKIP'
        };

        v2.ub = getUB(v2, n, capacity, sortedItems);
        if (v2.ub > bestV) {
            v2.state = 'active';
            queue.push(v2);
        } else {
            v2.state = 'pruned';
            v2.msg = `UB (${v2.ub.toFixed(1)}) ≤ Best (${bestV})`;
            queue.push(v2);
        }
    }
}

function renderTree(idx) {
    const nodesLayer = document.getElementById('tree-nodes');
    nodesLayer.innerHTML = '';

    const visibleSteps = steps.slice(0, idx + 1);
    const levels = {};

    visibleSteps.forEach(s => {
        const lvlKey = s.lvl + 1;
        if (!levels[lvlKey]) levels[lvlKey] = [];
        levels[lvlKey].push(s);
    });

    Object.keys(levels).sort((a, b) => a - b).forEach(lvl => {
        const div = document.createElement('div');
        div.className = 'level';
        levels[lvl].forEach(s => {
            const nDiv = document.createElement('div');
            nDiv.id = `node-${s.id}`;
            nDiv.className = `node ${s.state} ${s.type === 'PICK' ? 'pick' : (s.type === 'SKIP' ? 'not-pick' : '')}`;
            
            if (s.id === steps[idx].id) nDiv.classList.add('current');
            if (s.v === bestV && s.w <= capacity && s.state !== 'pruned' && currentStepIdx === steps.length - 1) {
                nDiv.classList.add('best');
            }

            let badge = '';
            if (s.type === 'PICK') badge = `<span class="branch-label pick-lbl">CHỌN ${sortedItems[s.lvl].name}</span>`;
            else if (s.type === 'SKIP') badge = `<span class="branch-label skip-lbl">BỎ ${sortedItems[s.lvl].name}</span>`;

            nDiv.innerHTML = `
                ${badge}
                <div class="node-id">Node #${s.id}</div>
                <div class="node-body">
                    <div>W: <b>${s.w}</b> | V: <b>${s.v}</b></div>
                    <div>UB: <b>${s.ub.toFixed(1)}</b></div>
                </div>
                ${s.state === 'pruned' ? `<div class="pruned-tag">✂ ${s.msg}</div>` : ''}
            `;
            nDiv.onclick = (e) => {
                e.stopPropagation();
                showDetail(s);
                document.querySelectorAll('.node').forEach(n => n.classList.remove('current'));
                nDiv.classList.add('current');
            };
            div.appendChild(nDiv);
        });
        nodesLayer.appendChild(div);
    });

    requestAnimationFrame(() => drawLines(visibleSteps));
}

function drawLines(visibleSteps) {
    const svg = document.getElementById('tree-svg');
    const canvas = document.getElementById('tree-canvas');
    
    // Đảm bảo kích thước SVG bằng kích thước canvas bên trong
    svg.setAttribute('width', canvas.scrollWidth);
    svg.setAttribute('height', canvas.scrollHeight);

    svg.innerHTML = `
        <defs>
            <marker id="arr-default" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                <path d="M 0 0 L 8 4 L 0 8 z" fill="#64748b" />
            </marker>
            <marker id="arr-active" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                <path d="M 0 0 L 8 4 L 0 8 z" fill="#38bdf8" />
            </marker>
            <marker id="arr-pruned" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                <path d="M 0 0 L 8 4 L 0 8 z" fill="#ef4444" />
            </marker>
        </defs>
    `;

    const canvasRect = canvas.getBoundingClientRect();

    visibleSteps.forEach(s => {
        if (s.pId === null) return;
        const pEl = document.getElementById(`node-${s.pId}`);
        const cEl = document.getElementById(`node-${s.id}`);
        if (!pEl || !cEl) return;

        const pr = pEl.getBoundingClientRect();
        const cr = cEl.getBoundingClientRect();

        // Tọa độ chuẩn xác trong không gian đã scale của Canvas
        const x1 = ((pr.left + pr.right) / 2 - canvasRect.left) / zoomScale;
        const y1 = (pr.bottom - canvasRect.top) / zoomScale;
        const x2 = ((cr.left + cr.right) / 2 - canvasRect.left) / zoomScale;
        const y2 = (cr.top - canvasRect.top) / zoomScale;

        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        const dy = (y2 - y1) * 0.5;
        const d = `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`;
        path.setAttribute("d", d);

        const isCurrent = (s.id === steps[currentStepIdx].id);
        if (isCurrent) {
            path.setAttribute("class", "line line-active");
            path.setAttribute("marker-end", "url(#arr-active)");
        } else if (s.state === 'pruned') {
            path.setAttribute("class", "line line-pruned");
            path.setAttribute("marker-end", "url(#arr-pruned)");
        } else {
            path.setAttribute("class", "line");
            path.setAttribute("marker-end", "url(#arr-default)");
        }

        svg.appendChild(path);
    });
}

function showDetail(node) {
    const itemName = node.lvl >= 0 && sortedItems[node.lvl] ? sortedItems[node.lvl].name : 'Gốc (Chưa chọn)';
    document.getElementById('detail-content').innerHTML = `
        <div class="stat-card">
            <span class="lbl">Mã Node</span>
            <span class="val">#${node.id}</span>
        </div>
        <div class="stat-card">
            <span class="lbl">Đang xét</span>
            <span class="val">${itemName}</span>
        </div>
        <div class="stat-card">
            <span class="lbl">Khối lượng (W)</span>
            <span class="val">${node.w} / ${capacity}</span>
        </div>
        <div class="stat-card">
            <span class="lbl">Giá trị (V)</span>
            <span class="val" style="color:var(--primary)">${node.v}</span>
        </div>
        <div class="stat-card">
            <span class="lbl">Cận trên (UB)</span>
            <span class="val" style="color:var(--warning)">${node.ub.toFixed(2)}</span>
        </div>
        <div class="stat-card full-col">
            <span class="lbl">Trạng thái:</span>
            <b style="color: ${node.state === 'pruned' ? 'var(--danger)' : 'var(--success)'}">
                ${node.state === 'pruned' ? 'Đã cắt tỉa (' + node.msg + ')' : 'Hợp lệ (Đang duyệt)'}
            </b>
            <span style="margin-left:15px; color:#94a3b8">Danh sách trong túi: [ ${node.path.length ? node.path.join(', ') : 'Rỗng'} ]</span>
        </div>
    `;
    document.getElementById('current-best').innerText = bestV;
}

function nextStep() {
    if (currentStepIdx < steps.length - 1) {
        currentStepIdx++;
        renderTree(currentStepIdx);
        showDetail(steps[currentStepIdx]);
        if (currentStepIdx === steps.length - 1) showFinal();
    } else {
        clearInterval(autoInterval);
        autoInterval = null;
        document.getElementById('btn-auto').innerText = 'Chạy tự động';
    }
}

function prevStep() {
    if (currentStepIdx > 0) {
        currentStepIdx--;
        renderTree(currentStepIdx);
        showDetail(steps[currentStepIdx]);
        document.getElementById('result').classList.add('hidden');
    }
}

function toggleAuto() {
    const btn = document.getElementById('btn-auto');
    if (autoInterval) {
        clearInterval(autoInterval);
        autoInterval = null;
        btn.innerText = 'Chạy tự động';
    } else {
        btn.innerText = 'Tạm dừng ⏸';
        const speed = 2100 - document.getElementById('speed').value;
        autoInterval = setInterval(nextStep, speed);
    }
}

function showFinal() {
    document.getElementById('result').classList.remove('hidden');
    document.getElementById('res-v').innerText = bestV;
    document.getElementById('res-c').innerText = capacity;
    
    const finalW = rawItems.filter(i => bestPath.includes(i.name)).reduce((a, b) => a + b.w, 0);
    document.getElementById('res-w').innerText = finalW;
    document.getElementById('res-items').innerHTML = bestPath.length 
        ? bestPath.map(p => `<span class="res-tag">✔ ${p}</span>`).join('') 
        : '<i>Không chọn vật nào</i>';

    document.getElementById('stat-brute').innerText = Math.pow(2, rawItems.length);
    document.getElementById('stat-bnb').innerText = steps.length;
    document.getElementById('stat-pruned').innerText = steps.filter(s => s.state === 'pruned').length;
}

function resetSim() {
    clearInterval(autoInterval);
    autoInterval = null;
    document.getElementById('btn-auto').innerText = 'Chạy tự động';
    document.getElementById('result').classList.add('hidden');
}