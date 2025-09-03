document.addEventListener('DOMContentLoaded', () => {
    const socket = io.connect(location.protocol + '//' + document.domain + ':' + location.port);

    const canvas = document.getElementById('gridCanvas');
    const ctx = canvas.getContext('2d');
    const canvasContainer = document.querySelector('.canvas-container');

    // Inputs da interface
    const widthInput = document.getElementById('width');
    const heightInput = document.getElementById('height');
    const imperfectionInput = document.getElementById('imperfection');
    const imperfectionValueSpan = document.getElementById('imperfectionValue');
    const heuristicSelect = document.getElementById('heuristic'); // Novo
    const metricsPanel = document.getElementById('metrics-panel'); // Novo

    function validateNumberInput(input) {
        const min = parseInt(input.min);
        const max = parseInt(input.max);
        let value = parseInt(input.value);
        if (isNaN(value)) value = min;
        if (value > max) value = max;
        if (value < min) value = min;
        if (value % 2 === 0) value--;
        input.value = value;
    }
    widthInput.addEventListener('change', () => validateNumberInput(widthInput));
    heightInput.addEventListener('change', () => validateNumberInput(heightInput));

    let M = parseInt(heightInput.value);
    let N = parseInt(widthInput.value);
    let CELL_SIZE;

    const COLORS = {
        bg: "white", obstacle: "#2c3e50", path: "#2ecc71",
        open: "rgba(241, 196, 15, 0.5)", closed: "rgba(52, 152, 219, 0.5)",
        start: "#e74c3c", end: "#9b59b6", grid_line: "#ecf0f1"
    };

    let start = { x: 1, y: 1 };
    let end = { x: M - 2, y: N - 2 };
    let obstacles = new Set();
    let isDrawing = false;
    let isAnimating = false;
    let lastAnimationData = {};

    function clearMetrics() {
        metricsPanel.style.display = 'none';
        metricsPanel.innerHTML = '';
    }

    function setupCanvas() {
        M = parseInt(heightInput.value);
        N = parseInt(widthInput.value);

        if (M % 2 === 0) M++;
        if (N % 2 === 0) N++;
        heightInput.value = M;
        widthInput.value = N;

        // --- LÓGICA DE RESPONSIVIDADE ---
        const containerWidth = canvasContainer.clientWidth - 40; // Subtrai o padding
        const containerHeight = canvasContainer.clientHeight - 40;

        // Calcula o tamanho da célula com base na dimensão que mais restringe
        const cellWidth = Math.floor(containerWidth / N);
        const cellHeight = Math.floor(containerHeight / M);
        CELL_SIZE = Math.min(cellWidth, cellHeight);
        
        canvas.width = N * CELL_SIZE;
        canvas.height = M * CELL_SIZE;
        // --- FIM DA LÓGICA ---
        
        start = { x: 1, y: 1 };
        end = { x: M - 2, y: N - 2 };
        
        lastAnimationData = {};
        clearMetrics();
        drawGrid();
    }

    function drawGrid(animationData = {}) { /* ... sem alterações ... */
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (let r = 0; r < M; r++) {
            for (let c = 0; c < N; c++) {
                let color = COLORS.bg;
                const key = `${r}-${c}`;
                if (animationData.open?.has(key)) color = COLORS.open;
                if (animationData.closed?.has(key)) color = COLORS.closed;
                if (obstacles.has(key)) color = COLORS.obstacle;
                if (animationData.path?.has(key)) color = COLORS.path;
                if (r === start.x && c === start.y) color = COLORS.start;
                if (r === end.x && c === end.y) color = COLORS.end;
                ctx.fillStyle = color;
                ctx.fillRect(c * CELL_SIZE, r * CELL_SIZE, CELL_SIZE, CELL_SIZE);
            }
        }
        for (let r = 0; r <= M; r++) {
            ctx.beginPath();
            ctx.moveTo(0, r * CELL_SIZE);
            ctx.lineTo(canvas.width, r * CELL_SIZE);
            ctx.strokeStyle = COLORS.grid_line;
            ctx.stroke();
        }
        for (let c = 0; c <= N; c++) {
            ctx.beginPath();
            ctx.moveTo(c * CELL_SIZE, 0);
            ctx.lineTo(c * CELL_SIZE, canvas.height);
            ctx.strokeStyle = COLORS.grid_line;
            ctx.stroke();
        }
    }

    function setControlsDisabled(state) {
        document.getElementById('solveBtn').disabled = state;
        document.getElementById('mazeBtn').disabled = state;
        document.getElementById('clearBtn').disabled = state;
        widthInput.disabled = state;
        heightInput.disabled = state;
        heuristicSelect.disabled = state; // Desativa o seletor durante a animação
    }

    function solve() {
        if (isAnimating) return;
        isAnimating = true;
        setControlsDisabled(true);
        lastAnimationData = {};
        clearMetrics();
        drawGrid();

        const obstacleArray = Array.from(obstacles).map(obs => obs.split('-').map(Number));
        
        // Emite o evento com a heurística selecionada
        socket.emit('solve_maze', {
            m: M, n: N,
            start: [start.x, start.y],
            end: [end.x, end.y],
            obstacles: obstacleArray,
            speed: parseInt(document.getElementById('speed').value),
            heuristic: heuristicSelect.value // NOVO
        });
    }
    
    async function generateMaze() {
        if (isAnimating) return;
        setupCanvas();
        obstacles.clear();
        const response = await fetch('/generate_maze_api', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                m: M,
                n: N,
                imperfection: parseFloat(imperfectionInput.value)
            })
        });
        const data = await response.json();
        data.obstacles.forEach(([r, c]) => obstacles.add(`${r}-${c}`));
        drawGrid();
    }
    
    function clearAll() {
        if (isAnimating) return;
        setupCanvas();
        obstacles.clear();
        clearMetrics();
        drawGrid();
    }

    function handleDraw(e) { /* ... sem alterações ... */
        e.preventDefault();
        if (isAnimating) return;
        const rect = canvas.getBoundingClientRect();
        const c = Math.floor((e.clientX - rect.left) / CELL_SIZE);
        const r = Math.floor((e.clientY - rect.top) / CELL_SIZE);
        if (r < 0 || r >= M || c < 0 || c >= N) return;
        if ((r === start.x && c === start.y) || (r === end.x && c === end.y)) return;
        const key = `${r}-${c}`;
        if (e.buttons === 1) obstacles.add(key);
        else if (e.buttons === 2) obstacles.delete(key);
        drawGrid();
    }

    socket.on('update_step', (data) => {
        const step = data.step;
        lastAnimationData = {
            open: new Set(step.open.map(([r, c]) => `${r}-${c}`)),
            closed: new Set(step.closed.map(([r, c]) => `${r}-${c}`))
        };
        drawGrid(lastAnimationData);
    });

    // Listener de solução modificado para aceitar métricas
    socket.on('solution_path', (data) => {
        lastAnimationData.path = new Set(data.path.map(([r, c]) => `${r}-${c}`));
        drawGrid(lastAnimationData);
        
        // Exibe as métricas
        const metrics = data.metrics;
        if (metrics) {
            metricsPanel.innerHTML = `
                <p><strong>Comprimento do Caminho:</strong> ${metrics.path_length}</p>
                <p><strong>Custo do Caminho:</strong> ${metrics.path_cost}</p>
                <p><strong>Nós Expandidos:</strong> ${metrics.nodes_expanded}</p>
            `;
            metricsPanel.style.display = 'block';
        }

        isAnimating = false;
        setControlsDisabled(false);
    });

    canvas.addEventListener('mousedown', (e) => { isDrawing = true; handleDraw(e); });
    canvas.addEventListener('mousemove', (e) => { if (isDrawing) handleDraw(e); });
    canvas.addEventListener('mouseup', () => isDrawing = false);
    canvas.addEventListener('mouseleave', () => isDrawing = false);
    canvas.addEventListener('contextmenu', e => e.preventDefault());

    document.getElementById('solveBtn').onclick = solve;
    document.getElementById('mazeBtn').onclick = generateMaze;
    document.getElementById('clearBtn').onclick = clearAll;

    imperfectionInput.addEventListener('input', (e) => {
        imperfectionValueSpan.textContent = `${Math.round(e.target.value * 100)}%`;
    });

    window.addEventListener('resize', setupCanvas);

    imperfectionValueSpan.textContent = `${Math.round(imperfectionInput.value * 100)}%`;
    setupCanvas();
});
