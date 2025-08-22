from flask import Flask, jsonify, request, render_template
from flask_cors import CORS
import heapq
import time
import random
from typing import List, Tuple, Optional, Set

# --- LÓGICA DO ALGORITMO A* E GERAÇÃO DE LABIRINTO ---

def generate_maze(m: int, n: int, imperfection: float = 0.0) -> List[Tuple[int, int]]:
    if m % 2 == 0: m += 1
    if n % 2 == 0: n += 1

    grid = [[1 for _ in range(n)] for _ in range(m)]
    
    def get_neighbors(x, y):
        neighbors = []
        for dx, dy in [(-2, 0), (2, 0), (0, -2), (0, 2)]:
            nx, ny = x + dx, y + dy
            if 0 < nx < m - 1 and 0 < ny < n - 1:
                neighbors.append((nx, ny))
        return neighbors

    def carve_passages_from(x, y, grid):
        stack = [(x, y)]
        grid[x][y] = 0
        while stack:
            cx, cy = stack[-1]
            neighbors = get_neighbors(cx, cy)
            unvisited_neighbors = [(nx, ny) for nx, ny in neighbors if grid[nx][ny] == 1]
            if unvisited_neighbors:
                nx, ny = random.choice(unvisited_neighbors)
                wall_x, wall_y = (cx + nx) // 2, (cy + ny) // 2
                grid[wall_x][wall_y] = 0
                grid[nx][ny] = 0
                stack.append((nx, ny))
            else:
                stack.pop()

    start_x, start_y = (1, 1)
    carve_passages_from(start_x, start_y, grid)

    # Lógica de imperfeição
    if imperfection > 0:
        internal_walls = []
        for r in range(1, m - 1):
            for c in range(1, n - 1):
                if grid[r][c] == 1:
                    internal_walls.append((r, c))
        
        walls_to_remove_count = int(len(internal_walls) * imperfection)
        walls_to_remove = random.sample(internal_walls, walls_to_remove_count)
        
        for r, c in walls_to_remove:
            grid[r][c] = 0

    obstacles = []
    for r in range(m):
        for c in range(n):
            if grid[r][c] == 1:
                obstacles.append((r, c))
    
    return obstacles

class Position:
    def __init__(self, x: int, y: int):
        self.x, self.y = x, y
        self.parent: Optional['Position'] = None
        self.info: int = 0
        self.cost: float = float('inf')
        self.f: float = float('inf')

    def __eq__(self, other): return isinstance(other, Position) and self.x == other.x and self.y == other.y
    def __hash__(self): return hash((self.x, self.y))
    def __lt__(self, other): return self.f < other.f if isinstance(other, Position) else NotImplemented

class Grid:
    def __init__(self, m: int, n: int, obstacles: Optional[List[Tuple[int, int]]] = None):
        self.m, self.n = m, n
        self.matrix: List[List[Position]] = [[Position(x, y) for y in range(n)] for x in range(m)]
        if obstacles: self.set_obstacles(obstacles)

    def set_obstacles(self, obstacles: List[Tuple[int, int]]):
        for x, y in obstacles:
            if 0 <= x < self.m and 0 <= y < self.n: self.matrix[x][y].info = 1

    def get(self, x: int, y: int) -> Position: return self.matrix[x][y]

    def neighbors(self, pos: Position) -> List[Tuple[Position, int]]:
        result, (x, y) = [], (pos.x, pos.y)
        offsets = [(-1, 0, 10), (1, 0, 10), (0, -1, 10), (0, 1, 10), (-1, -1, 14), (-1, 1, 14), (1, -1, 14), (1, 1, 14)]
        for dx, dy, cost in offsets:
            nx, ny = x + dx, y + dy
            if 0 <= nx < self.m and 0 <= ny < self.n:
                if abs(dx) + abs(dy) == 2: # Movimento diagonal
                    if self.matrix[x + dx][y].info != 1 and self.matrix[x][y + dy].info != 1:
                        result.append((self.matrix[nx][ny], cost))
                else: # Movimento ortogonal
                    result.append((self.matrix[nx][ny], cost))
        return result

def heuristic(a: Position, b: Position) -> int: return 10 * (abs(a.x - b.x) + abs(a.y - b.y))

def reconstruct_path(current: Position) -> List[Tuple[int, int]]:
    path = []
    while current: path.append((current.x, current.y)); current = current.parent
    return path[::-1]

class AStarSolver:
    def __init__(self, grid: Grid): self.grid = grid

    def run(self, origin_pos: Position, dest_pos: Position):
        open_heap, open_set, closed_set, steps = [], {origin_pos}, set(), []
        origin_pos.cost, origin_pos.f = 0, heuristic(origin_pos, dest_pos)
        heapq.heappush(open_heap, origin_pos)
        while open_heap:
            current = heapq.heappop(open_heap)
            if current not in open_set: continue
            open_set.remove(current)
            closed_set.add(current)
            steps.append({
                "open": [(p.x, p.y) for p in open_set],
                "closed": [(p.x, p.y) for p in closed_set]
            })
            if current == dest_pos: return reconstruct_path(current), steps
            for neighbor, move_cost in self.grid.neighbors(current):
                if neighbor.info == 1 or neighbor in closed_set: continue
                tentative_g = current.cost + move_cost
                if tentative_g < neighbor.cost:
                    neighbor.parent, neighbor.cost = current, tentative_g
                    neighbor.f = tentative_g + heuristic(neighbor, dest_pos)
                    if neighbor not in open_set:
                        open_set.add(neighbor)
                        heapq.heappush(open_heap, neighbor)
        return [], steps

# --- CONFIGURAÇÃO DO SERVIDOR FLASK ---

app = Flask(__name__, template_folder='templates', static_folder='static')
CORS(app)

@app.route('/')
def index(): return render_template('index.html')

@app.route('/generate_maze_api', methods=['POST'])
def generate_maze_api():
    data = request.json
    m = int(data['m'])
    n = int(data['n'])
    imperfection = float(data.get('imperfection', 0.0))
    obstacles = generate_maze(m, n, imperfection)
    return jsonify({'obstacles': obstacles})

@app.route('/solve', methods=['POST'])
def solve():
    data = request.json
    m, n = int(data['m']), int(data['n'])
    start, end = tuple(data['start']), tuple(data['end'])
    obstacles_coords = [tuple(obs) for obs in data['obstacles']]
    grid = Grid(m, n, obstacles=obstacles_coords)
    grid.get(*start).info, grid.get(*end).info = 0, 0
    solver = AStarSolver(grid)
    origin_pos, dest_pos = grid.get(*start), grid.get(*end)
    path, steps = solver.run(origin_pos, dest_pos)
    return jsonify({'path': path, 'steps': steps})

if __name__ == '__main__':
    app.run(debug=True, port=5000)
