// ============================================================================
// DARK SOULS: COMPREHENSIVE GOD-MODE DEV MAP & CARTOGRAPHY RADAR
// Visualizes all 350 Locations, 135 Bosses, 330 NPCs, 640 Mobs, Bonfires, Architecture & Live Player Tracker
// Features: Click-to-Teleport, Pan & Zoom, Search Filter, Elevation Layering
// ============================================================================

(function() {
    'use strict';

    class DarkSoulsDevMap {
        constructor(game) {
            this.game = game;
            this.canvas = null;
            this.ctx = null;
            this.isOpen = false;
            
            // Map view transformation - Tactical zoom for 5x Colossal Megalithic Realm
            this.scale = 0.016; // pixels per meter
            this.offsetX = 0;
            this.offsetZ = 0;
            this.isDragging = false;
            this.dragStartX = 0;
            this.dragStartZ = 0;
            
            // Active filters
            this.layers = {
                locations: true,
                bosses: true,
                npcs: true,
                bonfires: true,
                lore: true,
                architecture: true,
                grid: true
            };
            this.elevationFilter = 'ALL'; // 'ALL', 'SURFACE', 'RAMPARTS', 'DEPTHS'
            this.searchQuery = '';
            this.hoveredItem = null;
            this.cursorWorldPos = { x: 0, z: 0 };
            
            // World boundaries for auto-framing
            this.worldCenter = { x: 0, z: 200 };
            
            this.initDOM();
            this.bindEvents();
        }

        initDOM() {
            this.canvas = document.getElementById('dev-map-canvas');
            if (this.canvas) {
                this.ctx = this.canvas.getContext('2d');
            }
        }

        bindEvents() {
            // Hotkey [M] to toggle Dev Map
            window.addEventListener('keydown', (e) => {
                if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
                if (e.code === 'KeyM' || e.key === 'm' || e.key === 'M' || e.key === 'ь' || e.key === 'Ь') {
                    this.toggle();
                }
            });

            if (!this.canvas) return;

            // Pan with mouse drag
            this.canvas.addEventListener('mousedown', (e) => {
                this.isDragging = true;
                this.dragStartX = e.clientX;
                this.dragStartZ = e.clientY;
            });

            window.addEventListener('mouseup', () => {
                this.isDragging = false;
            });

            this.canvas.addEventListener('mousemove', (e) => {
                const rect = this.canvas.getBoundingClientRect();
                const mouseX = e.clientX - rect.left;
                const mouseY = e.clientY - rect.top;

                if (this.isDragging) {
                    const dx = e.clientX - this.dragStartX;
                    const dy = e.clientY - this.dragStartZ;
                    this.offsetX += dx;
                    this.offsetZ += dy;
                    this.dragStartX = e.clientX;
                    this.dragStartZ = e.clientY;
                    this.render();
                    return;
                }

                // Update world coordinates under cursor
                this.cursorWorldPos = this.screenToWorld(mouseX, mouseY);
                this.updateHoveredItem(mouseX, mouseY);
                this.updateCoordinateHUD();
                this.render();
            });

            // Zoom with mouse wheel
            this.canvas.addEventListener('wheel', (e) => {
                e.preventDefault();
                const zoomFactor = e.deltaY < 0 ? 1.15 : 0.87;
                this.zoom(zoomFactor, e.clientX, e.clientY);
            }, { passive: false });

            // Click to teleport or select
            this.canvas.addEventListener('click', (e) => {
                if (Math.abs(e.clientX - this.dragStartX) > 6 || Math.abs(e.clientY - this.dragStartZ) > 6) return;
                const rect = this.canvas.getBoundingClientRect();
                const mouseX = e.clientX - rect.left;
                const mouseY = e.clientY - rect.top;

                const clickedItem = this.getItemAt(mouseX, mouseY);
                if (clickedItem) {
                    this.teleportToItem(clickedItem);
                } else {
                    const wPos = this.screenToWorld(mouseX, mouseY);
                    this.teleportToWorldCoords(wPos.x, wPos.z);
                }
            });

            // Touch support for tablets & mobile
            let touchStartX = 0, touchStartY = 0;
            this.canvas.addEventListener('touchstart', (e) => {
                if (e.touches.length === 1) {
                    this.isDragging = true;
                    touchStartX = e.touches[0].clientX;
                    touchStartY = e.touches[0].clientY;
                    this.dragStartX = touchStartX;
                    this.dragStartZ = touchStartY;
                }
            }, { passive: true });

            this.canvas.addEventListener('touchmove', (e) => {
                if (e.touches.length === 1 && this.isDragging) {
                    const dx = e.touches[0].clientX - touchStartX;
                    const dy = e.touches[0].clientY - touchStartY;
                    this.offsetX += dx;
                    this.offsetZ += dy;
                    touchStartX = e.touches[0].clientX;
                    touchStartY = e.touches[0].clientY;
                    this.render();
                }
            }, { passive: true });

            this.canvas.addEventListener('touchend', (e) => {
                this.isDragging = false;
            });
        }

        zoom(factor, clientX, clientY) {
            const oldScale = this.scale;
            this.scale = Math.max(0.005, Math.min(8.0, this.scale * factor));
            
            if (this.canvas && clientX !== undefined && clientY !== undefined) {
                const rect = this.canvas.getBoundingClientRect();
                const mouseX = clientX - rect.left;
                const mouseY = clientY - rect.top;
                
                // Keep mouse point steady while zooming
                const worldX = (mouseX - (this.canvas.width / 2 + this.offsetX)) / oldScale;
                const worldZ = (mouseY - (this.canvas.height / 2 + this.offsetZ)) / oldScale;
                
                this.offsetX = mouseX - this.canvas.width / 2 - worldX * this.scale;
                this.offsetZ = mouseY - this.canvas.height / 2 - worldZ * this.scale;
            }
            this.render();
        }

        worldToScreen(x, z) {
            const cx = this.canvas.width / 2 + this.offsetX;
            const cz = this.canvas.height / 2 + this.offsetZ;
            return {
                x: cx + (x - this.worldCenter.x) * this.scale,
                y: cz + (z - this.worldCenter.z) * this.scale
            };
        }

        screenToWorld(sx, sy) {
            const cx = this.canvas.width / 2 + this.offsetX;
            const cz = this.canvas.height / 2 + this.offsetZ;
            return {
                x: (sx - cx) / this.scale + this.worldCenter.x,
                z: (sy - cz) / this.scale + this.worldCenter.z
            };
        }

        open() {
            const modal = document.getElementById('dev-map-modal');
            if (!modal) return;
            modal.style.display = 'flex';
            this.isOpen = true;

            if (!this.canvas) this.initDOM();
            this.resizeCanvas();
            this.centerOnPlayer();
            this.render();

            if (this.game && this.game.audio && this.game.audio.playBellToll) {
                this.game.audio.playBellToll();
            }
        }

        close() {
            const modal = document.getElementById('dev-map-modal');
            if (modal) modal.style.display = 'none';
            this.isOpen = false;
        }

        toggle() {
            if (this.isOpen) this.close();
            else this.open();
        }

        centerOnPlayer() {
            if (this.game && this.game.playerMesh) {
                const p = this.game.playerMesh.position;
                this.offsetX = -(p.x - this.worldCenter.x) * this.scale;
                this.offsetZ = -(p.z - this.worldCenter.z) * this.scale;
            } else {
                this.offsetX = 0;
                this.offsetZ = 0;
            }
            this.render();
        }

        resetView() {
            this.scale = 0.08;
            this.offsetX = 0;
            this.offsetZ = 0;
            this.render();
        }

        resizeCanvas() {
            if (!this.canvas) return;
            const container = document.getElementById('dev-map-canvas-container');
            if (container) {
                this.canvas.width = container.clientWidth || 800;
                this.canvas.height = container.clientHeight || 560;
            } else {
                this.canvas.width = 800;
                this.canvas.height = 560;
            }
        }

        updateHoveredItem(mouseX, mouseY) {
            this.hoveredItem = this.getItemAt(mouseX, mouseY);
            const tooltip = document.getElementById('dev-map-tooltip');
            if (!tooltip) return;

            if (this.hoveredItem) {
                tooltip.style.display = 'block';
                tooltip.style.left = `${mouseX + 16}px`;
                tooltip.style.top = `${mouseY + 16}px`;
                tooltip.innerHTML = `
                    <div style="font-weight: 800; color: #ffd700; font-size: 0.85rem; letter-spacing: 1px;">
                        ${this.hoveredItem.icon || '📍'} ${this.hoveredItem.name.toUpperCase()}
                    </div>
                    <div style="font-size: 0.72rem; color: #a5d6a7; margin-top: 2px;">
                        🏷️ ${this.hoveredItem.type.toUpperCase()} &bull; ELEV: ${this.hoveredItem.elev || '0m'}
                    </div>
                    <div style="font-size: 0.72rem; color: #94a3b8; margin-top: 2px;">
                        🌐 COORDS: [${this.hoveredItem.x.toFixed(1)}, ${this.hoveredItem.y.toFixed(1)}, ${this.hoveredItem.z.toFixed(1)}]
                    </div>
                    ${this.hoveredItem.desc ? `<div style="font-size: 0.72rem; color: #cbd5e1; margin-top: 4px; font-style: italic;">${this.hoveredItem.desc}</div>` : ''}
                    <div style="font-size: 0.68rem; color: #00ffaa; margin-top: 6px; font-weight: 800;">
                        ⚡ CLICK TO INSTANT TELEPORT
                    </div>
                `;
            } else {
                tooltip.style.display = 'none';
            }
        }

        updateCoordinateHUD() {
            const hud = document.getElementById('dev-map-coords-hud');
            if (!hud) return;

            const pPos = this.game && this.game.playerMesh ? this.game.playerMesh.position : { x: 0, y: 0, z: 0 };
            const groundY = this.game && this.game.world ? this.game.world.getGroundHeight(this.cursorWorldPos.x, this.cursorWorldPos.z) : 0;

            hud.innerHTML = `
                <span>🧍 <b>PLAYER:</b> [X: ${pPos.x.toFixed(1)}m, Y: ${pPos.y.toFixed(1)}m, Z: ${pPos.z.toFixed(1)}m]</span>
                <span style="margin: 0 10px; color: #7c6848;">&bull;</span>
                <span>🎯 <b>CURSOR:</b> [X: ${this.cursorWorldPos.x.toFixed(1)}m, Z: ${this.cursorWorldPos.z.toFixed(1)}m &bull; Ground: ${groundY.toFixed(1)}m]</span>
                <span style="margin: 0 10px; color: #7c6848;">&bull;</span>
                <span style="color: #00e5ff;">🔍 <b>ZOOM:</b> ${(this.scale / 2.8).toFixed(1)}x</span>
            `;
        }

        getAllWorldItems() {
            const items = [];

            // 1. Locations (Capped & sampled for 60 FPS Dev Map rendering)
            if (this.layers.locations && window.DARK_SOULS_LOCATIONS) {
                const allLocs = window.DARK_SOULS_LOCATIONS;
                const step = (!this.searchQuery && allLocs.length > 1000) ? Math.ceil(allLocs.length / 800) : 1;
                let added = 0;
                for (let i = 0; i < allLocs.length; i += step) {
                    const loc = allLocs[i];
                    const elevNum = loc.pos[1];
                    let elevType = 'SURFACE';
                    if (elevNum > 2.0) elevType = 'RAMPARTS';
                    else if (elevNum < -1.5) elevType = 'DEPTHS';

                    if (this.elevationFilter !== 'ALL' && this.elevationFilter !== elevType) continue;
                    if (this.searchQuery && !loc.name.toLowerCase().includes(this.searchQuery) && !loc.zone.toLowerCase().includes(this.searchQuery)) continue;

                    items.push({
                        type: 'location',
                        id: loc.id,
                        name: loc.name,
                        zone: loc.zone,
                        x: loc.pos[0],
                        y: loc.pos[1],
                        z: loc.pos[2],
                        elev: loc.elev,
                        danger: loc.danger,
                        desc: loc.desc,
                        icon: '📍',
                        color: elevType === 'DEPTHS' ? '#00ffaa' : (elevType === 'RAMPARTS' ? '#ffd700' : '#ff7722')
                    });
                    added++;
                    if (added >= 1000) break;
                }
            }

            // 2. Bosses
            if (this.layers.bosses && this.game && this.game.combat && this.game.combat.bossRoster) {
                const roster = this.game.combat.bossRoster;
                const activeBoss = this.game.combat.boss;

                roster.forEach(b => {
                    if (this.searchQuery && !b.name.toLowerCase().includes(this.searchQuery)) return;
                    // Position bosses based on their arena
                    let bx = 0, by = 0, bz = 138;
                    if (b.id === 'nito') { bx = -20; by = -5.0; bz = 115; }
                    else if (b.id === 'taurus') { bx = 0; by = 0; bz = 52; }
                    else if (b.id === 'gargoyles') { bx = 24; by = 6.0; bz = 35; }
                    else if (b.id === 'capra') { bx = -14; by = 0; bz = 18; }
                    else if (b.id === 'gwyn') { bx = 0; by = 0; bz = 158; }

                    items.push({
                        type: 'boss',
                        id: b.id,
                        name: b.name,
                        x: bx,
                        y: by,
                        z: bz,
                        elev: `${by}m`,
                        desc: `HP: ${b.hp || 3000} &bull; Souls: ${b.souls || 10000} &bull; ${b.title || 'Lord of Cinder'}`,
                        icon: '👑',
                        color: '#ff3344',
                        isCurrent: activeBoss && activeBoss.id === b.id
                    });
                });
            }

            // 3. NPCs & 30 Iconic Merchants (In-World & Spawns)
            if (this.layers.npcs) {
                // Permanent Courtyard NPCs
                const courtyardNPCs = [
                    { id: 'npc_1_solaire', name: 'Solaire of Astora', x: -5.5, y: 0, z: 7.5, quote: 'Praise the Sun!', icon: '☀️' },
                    { id: 'npc_2_siegmeyer', name: 'Siegmeyer of Catarina', x: 7.5, y: 0, z: 3.5, quote: 'Hmm... Mmm...', icon: '🧅' },
                    { id: 'npc_164_fire_keeper_ds3', name: 'Fire Keeper of Firelink', x: -2.4, y: 0, z: -1.8, quote: 'Welcome home, Ashen One.', icon: '🔥' },
                    { id: 'npc_101_ranni_witch', name: 'Ranni the Witch', x: 4.8, y: 0, z: -8.0, quote: 'I stole death long ago.', icon: '🌙' }
                ];

                courtyardNPCs.forEach(npc => {
                    if (this.searchQuery && !npc.name.toLowerCase().includes(this.searchQuery)) return;
                    items.push({
                        type: 'npc',
                        id: npc.id,
                        name: npc.name,
                        x: npc.x,
                        y: npc.y,
                        z: npc.z,
                        elev: `${npc.y}m`,
                        desc: `"${npc.quote}"`,
                        icon: npc.icon,
                        color: '#00e5ff'
                    });
                });

                // 30 Iconic Soulsborne Merchants
                if (window.DARK_SOULS_MERCHANTS_30) {
                    window.DARK_SOULS_MERCHANTS_30.forEach(m => {
                        if (this.searchQuery && !m.name.toLowerCase().includes(this.searchQuery) && !m.zone.toLowerCase().includes(this.searchQuery)) return;
                        items.push({
                            type: 'npc',
                            id: m.id,
                            name: `🛒 ${m.name} (${m.title})`,
                            x: m.pos[0],
                            y: m.pos[1] || 0,
                            z: m.pos[2],
                            elev: `${m.pos[1] || 0}m`,
                            desc: `[${m.game} • ${m.zone}] "${m.quote}"`,
                            icon: m.icon || '🛒',
                            color: '#ffd700'
                        });
                    });
                }

                // Spawned Compendium Phantoms/Entities
                if (window.compendiumInstance && window.compendiumInstance.spawnedEntities) {
                    window.compendiumInstance.spawnedEntities.forEach(ent => {
                        if (ent && ent.parent && ent.userData.entry) {
                            const e = ent.userData.entry;
                            if (this.searchQuery && !e.name.toLowerCase().includes(this.searchQuery)) return;
                            items.push({
                                type: 'companion',
                                id: e.id,
                                name: e.name,
                                x: ent.position.x,
                                y: ent.position.y,
                                z: ent.position.z,
                                elev: `${ent.position.y.toFixed(1)}m`,
                                desc: `Active Summon Ally &bull; "${e.quote || ''}"`,
                                icon: '🧙',
                                color: '#ffd700'
                            });
                        }
                    });
                }
            }

            // 4. Bonfires & Waystones
            if (this.layers.bonfires) {
                const bonfires = [
                    { id: 'bonfire_firelink', name: 'Firelink Shrine Central Bonfire', x: 0, y: 0, z: 0, icon: '🜂' },
                    { id: 'bonfire_serpent', name: 'Emerald Serpent Courtyard Bonfire', x: 0, y: -4.0, z: -82, icon: '🜂' },
                    { id: 'bonfire_victory', name: 'Arena Victory Bonfire of Lords', x: 0, y: 0, z: 138, icon: '🜂' },
                    { id: 'waystone_golden', name: 'Golden Realm Waystone Portal', x: 0, y: 0, z: 154, icon: '⛩️' },
                    { id: 'fog_gate_main', name: 'White Fog Gate (Upper Arena Entrance)', x: 0, y: 1.0, z: 93, icon: '🌫️' },
                    { id: 'fog_gate_catacombs', name: 'Abyssal Fog Gate (Nito Crypt Entrance)', x: -20, y: -5.0, z: 94.5, icon: '🌫️' }
                ];

                bonfires.forEach(b => {
                    if (this.searchQuery && !b.name.toLowerCase().includes(this.searchQuery)) return;
                    items.push({
                        type: 'bonfire',
                        id: b.id,
                        name: b.name,
                        x: b.x,
                        y: b.y,
                        z: b.z,
                        elev: `${b.y}m`,
                        desc: 'Sacred checkpoint & warp point',
                        icon: b.icon,
                        color: '#ff5500'
                    });
                });
            }

            // 5. Lore Relics & Loot Drops
            if (this.layers.lore && this.game && this.game.loreBeacons) {
                this.game.loreBeacons.forEach(b => {
                    if (this.searchQuery && !b.loreTitle.toLowerCase().includes(this.searchQuery)) return;
                    items.push({
                        type: 'lore',
                        id: b.loreId,
                        name: b.loreTitle,
                        x: b.pos.x,
                        y: b.pos.y,
                        z: b.pos.z,
                        elev: `${b.pos.y.toFixed(1)}m`,
                        desc: 'Ancient Lordran Lore Relic',
                        icon: '💎',
                        color: '#e0c068'
                    });
                });
            }

            return items;
        }

        getItemAt(mouseX, mouseY) {
            const items = this.getAllWorldItems();
            let closest = null;
            let minDist = 14; // pixel radius

            for (const item of items) {
                const s = this.worldToScreen(item.x, item.z);
                const d = Math.hypot(mouseX - s.x, mouseY - s.y);
                if (d < minDist) {
                    closest = item;
                    minDist = d;
                }
            }
            return closest;
        }

        teleportToItem(item) {
            if (!this.game || !this.game.playerMesh) return;
            const targetY = typeof item.y === 'number' ? item.y : 0;
            this.game.playerMesh.position.set(item.x, targetY, item.z);

            const groundY = this.game.world ? this.game.world.getGroundHeight(item.x, item.z, targetY) : targetY;
            if (groundY > -20.0) {
                this.game.playerMesh.position.y = groundY;
            } else {
                this.game.playerMesh.position.y = targetY;
            }

            if (this.game.showNotification) {
                this.game.showNotification(`⚡ DEV MAP: WARPED TO ${item.name.toUpperCase()} [${item.x.toFixed(1)}, ${item.z.toFixed(1)}]`);
            }
            if (this.game.audio && this.game.audio.playRoll) {
                this.game.audio.playRoll();
            }
            this.render();
        }

        teleportToWorldCoords(x, z) {
            if (!this.game || !this.game.playerMesh) return;
            const groundY = this.game.world ? this.game.world.getGroundHeight(x, z) : 0;
            if (groundY < -25.0) {
                if (this.game.showNotification) {
                    this.game.showNotification(`⚠️ VOID CHASM: CANNOT TELEPORT OUTSIDE ARCHITECTURE BOUNDS!`);
                }
                return;
            }

            this.game.playerMesh.position.set(x, groundY, z);
            if (this.game.showNotification) {
                this.game.showNotification(`⚡ DEV MAP: TELEPORTED TO [X: ${x.toFixed(1)}, Z: ${z.toFixed(1)}] &bull; Y: ${groundY.toFixed(1)}m`);
            }
            if (this.game.audio && this.game.audio.playRoll) {
                this.game.audio.playRoll();
            }
            this.render();
        }

        render() {
            if (!this.canvas || !this.ctx || !this.isOpen) return;
            const ctx = this.ctx;
            const w = this.canvas.width;
            const h = this.canvas.height;

            // Clear Background (High-contrast tactical navy canvas)
            ctx.fillStyle = '#141c28';
            ctx.fillRect(0, 0, w, h);

            // 1. Draw Grid Lines (10m and 50m intervals)
            if (this.layers.grid) {
                ctx.lineWidth = 1;
                const minWorld = this.screenToWorld(0, 0);
                const maxWorld = this.screenToWorld(w, h);

                const startX = Math.floor(minWorld.x / 10) * 10;
                const endX = Math.ceil(maxWorld.x / 10) * 10;
                const startZ = Math.floor(minWorld.z / 10) * 10;
                const endZ = Math.ceil(maxWorld.z / 10) * 10;

                for (let x = startX; x <= endX; x += 10) {
                    const isMajor = x % 50 === 0;
                    ctx.strokeStyle = isMajor ? 'rgba(0, 229, 255, 0.45)' : 'rgba(255, 255, 255, 0.12)';
                    const s = this.worldToScreen(x, 0);
                    ctx.beginPath();
                    ctx.moveTo(s.x, 0);
                    ctx.lineTo(s.x, h);
                    ctx.stroke();

                    if (isMajor) {
                        ctx.fillStyle = 'rgba(0, 229, 255, 0.75)';
                        ctx.font = '10px monospace';
                        ctx.fillText(`X:${x}m`, s.x + 3, 12);
                    }
                }

                for (let z = startZ; z <= endZ; z += 10) {
                    const isMajor = z % 50 === 0;
                    ctx.strokeStyle = isMajor ? 'rgba(0, 229, 255, 0.45)' : 'rgba(255, 255, 255, 0.12)';
                    const s = this.worldToScreen(0, z);
                    ctx.beginPath();
                    ctx.moveTo(0, s.y);
                    ctx.lineTo(w, s.y);
                    ctx.stroke();

                    if (isMajor) {
                        ctx.fillStyle = 'rgba(0, 229, 255, 0.75)';
                        ctx.font = '10px monospace';
                        ctx.fillText(`Z:${z}m`, 4, s.y - 3);
                    }
                }
            }

            // 2. Draw Architecture Footprint & Walkable Slabs
            if (this.layers.architecture) {
                // Expanded Grand Courtyard (Surface 0m)
                this.drawZoneRect(ctx, -40, -45, 80, 75, "rgba(40, 30, 20, 0.65)", "#7c6848", "EXPANDED COURTYARD & BONFIRE (0m)");

                // Watchtower Ramparts (+6m) - 248m length!
                this.drawZoneRect(ctx, 15, 20, 15, 255, "rgba(60, 50, 15, 0.55)", "#ffd700", "WATCHTOWER RAMPARTS (+6m) [248m]");

                // Royal Highway Viaduct (0m) - 240m length!
                this.drawZoneRect(ctx, -8, 25, 16, 250, "rgba(30, 35, 45, 0.65)", "#4fc3f7", "ROYAL HIGHWAY VIADUCT (0m) [240m]");

                // Upper Boss Arena (0m) - Repositioned at z = 275 - 390
                this.drawZoneRect(ctx, -30, 275, 60, 115, "rgba(50, 20, 25, 0.65)", "#ff4444", "UPPER CITADEL ARENA OF LORDS (0m)");

                // Flooded Catacombs & Crypt (-5m) - 248m length!
                this.drawZoneRect(ctx, -30, 25, 20, 250, "rgba(10, 45, 30, 0.65)", "#00ffaa", "FLOODED CATACOMBS CRYPT (-5m) [248m]");

                // Sunken Serpent Courtyard (-4m)
                this.drawZoneRect(ctx, -35, -95, 70, 50, "rgba(15, 30, 40, 0.65)", "#00e5ff", "SERPENT SANCTUARY (-4m)");

                // Outside Realm: Darkroot Archtrees & Expanded Wildlands
                this.drawZoneRect(ctx, -4550, -1550, 4522, 3100, "rgba(18, 45, 28, 0.35)", "#22c55e", "OUTSIDE REALM & EXPEDITIONS: WEST WILDLANDS & ARCHTREES (0m)");
                this.drawZoneRect(ctx, -85, 20, 60, 40, "rgba(10, 45, 60, 0.65)", "#00f5ff", "🛸 FALLEN STARSHIP BAZAAR (30 MERCHANTS)");
                this.drawZoneRect(ctx, -285, 50, 50, 50, "rgba(55, 15, 15, 0.60)", "#ef4444", "🌋 JAGGED PEAK CALDERA (+4m)");
                this.drawZoneRect(ctx, -195, -135, 40, 40, "rgba(50, 15, 25, 0.60)", "#f97316", "🏰 SHADOW KEEP RAMPARTS (+4m)");
                this.drawZoneRect(ctx, -265, -105, 40, 40, "rgba(65, 45, 10, 0.65)", "#eab308", "👁️ FRENZIED FLAME ABYSS (-4m)");
                this.drawZoneRect(ctx, -115, 75, 40, 40, "rgba(45, 15, 30, 0.60)", "#ec4899", "🌸 HALIGTREE CANOPY ROOTS (+2m)");
                this.drawZoneRect(ctx, -290, -45, 40, 40, "rgba(40, 40, 15, 0.60)", "#eab308", "⚡ ARCHDRAGON THUNDER BELFRY (+7m)");
                this.drawZoneRect(ctx, -140, -130, 40, 40, "rgba(10, 35, 55, 0.60)", "#06b6d4", "💎 CRYSTALIAN MATRIX (-2m)");
                this.drawZoneRect(ctx, -100, -125, 35, 35, "rgba(20, 20, 45, 0.60)", "#38bdf8", "⛓️ BLOODHOUND EVERGAOL (0m)");
                this.drawZoneRect(ctx, -540, 120, 40, 40, "rgba(65, 10, 20, 0.65)", "#f43f5e", "🩸 MOHGWYN BLOOD MAUSOLEUM (-6m)");
                this.drawZoneRect(ctx, -570, -100, 40, 40, "rgba(35, 20, 45, 0.65)", "#c084fc", "🔥 BLACK FLAME SANCTUM (+8m)");
                this.drawZoneRect(ctx, -600, 20, 40, 40, "rgba(60, 45, 15, 0.65)", "#fbbf24", "⚡ TIMELESS EYE STORM SANCTUARY (+14m)");
                this.drawZoneRect(ctx, -530, -180, 40, 40, "rgba(10, 40, 35, 0.65)", "#2dd4bf", "💀 DEEPROOT PRINCE OF DEATH (-8m)");
                this.drawZoneRect(ctx, -590, 200, 40, 40, "rgba(15, 45, 30, 0.65)", "#34d399", "🐉 SUNKEN CITY OF SHULVA (-5m)");
                this.drawZoneRect(ctx, -560, -240, 40, 40, "rgba(60, 25, 10, 0.65)", "#fb923c", "⚔️ BRUME TOWER SMELTER (+10m)");
                this.drawZoneRect(ctx, -620, -140, 40, 40, "rgba(20, 45, 60, 0.65)", "#38bdf8", "❄️ CASTLE SOL ECLIPSE (+6m)");
                this.drawZoneRect(ctx, -640, 140, 40, 40, "rgba(15, 30, 65, 0.65)", "#60a5fa", "🌙 CARIAN LUNAR SPIRE (+12m)");
                this.drawZoneRect(ctx, -660, -200, 40, 40, "rgba(65, 10, 30, 0.65)", "#f43f5e", "🌸 HALIGTREE AEONIA ROOTS (-4m)");
                this.drawZoneRect(ctx, -700, -60, 40, 40, "rgba(65, 55, 10, 0.65)", "#fde047", "👑 ENIR-ILIM DIVINE GATE (+16m)");
                this.drawZoneRect(ctx, -670, 60, 40, 40, "rgba(60, 20, 10, 0.65)", "#ea580c", "🗡️ IRON KEEP ALONNE DOJO (+8m)");
                this.drawZoneRect(ctx, -710, 100, 40, 40, "rgba(20, 50, 60, 0.65)", "#38bdf8", "🔥 OLD CHAOS IVORY THRONE (-7m)");
                this.drawZoneRect(ctx, -740, -240, 40, 40, "rgba(45, 45, 50, 0.65)", "#cbd5e1", "⏳ ASYLUM OF GAEL ASHEN DUNES (+2m)");
                this.drawZoneRect(ctx, -750, 0, 40, 40, "rgba(40, 10, 65, 0.65)", "#a855f7", "🐉 RINGED CITY MIDIR CHASM (-10m)");
                this.drawZoneRect(ctx, -690, 220, 40, 40, "rgba(50, 10, 20, 0.65)", "#06b6d4", "🌕 NIGHTMARE CORPSE-RIVER (-3m)");
                this.drawZoneRect(ctx, -730, -160, 40, 40, "rgba(55, 15, 60, 0.65)", "#e879f9", "🕰️ ASTRAL CLOCKTOWER BALCONY (+14m)");
                this.drawZoneRect(ctx, -800, -120, 40, 40, "rgba(65, 15, 10, 0.65)", "#ef4444", "🌋 JAGGED PEAK TYRANT SUMMIT (+22m)");
                this.drawZoneRect(ctx, -820, 160, 40, 40, "rgba(10, 40, 55, 0.65)", "#06b6d4", "🌊 FISHING HAMLET ORPHAN COAST (-8m)");
                this.drawZoneRect(ctx, -840, -300, 40, 40, "rgba(60, 25, 10, 0.65)", "#f97316", "🔥 KILN OF FIRST FLAME DAIS (+4m)");
                this.drawZoneRect(ctx, -780, -340, 40, 40, "rgba(45, 50, 55, 0.65)", "#94a3b8", "🪨 ASH LAKE PRIMEVAL HOLLOW (-12m)");
                this.drawZoneRect(ctx, -860, -180, 40, 40, "rgba(45, 10, 60, 0.65)", "#a855f7", "🌌 ASTEL VOID GROTTO CLOISTER (-15m)");
                this.drawZoneRect(ctx, -810, 260, 40, 40, "rgba(25, 40, 65, 0.65)", "#60a5fa", "👑 CAINHURST FROZEN SPIRE (+18m)");
                this.drawZoneRect(ctx, -830, 60, 40, 40, "rgba(60, 40, 10, 0.65)", "#f59e0b", "🏯 FOUNTAINHEAD SACRED WATERWAY (+8m)");
                this.drawZoneRect(ctx, -780, 360, 40, 40, "rgba(50, 45, 20, 0.65)", "#eab308", "🛡️ SEN'S SKYWARD IRON RAMPART (+14m)");
                this.drawZoneRect(ctx, -940, -280, 40, 40, "rgba(20, 35, 55, 0.65)", "#38bdf8", "❄️ ARIANDEL CHAPEL OF FRIEDE (+10m)");
                this.drawZoneRect(ctx, -960, -100, 40, 40, "rgba(65, 50, 15, 0.65)", "#fbbf24", "⚡ ARCHDRAGON STORM COLOSSEUM (+24m)");
                this.drawZoneRect(ctx, -950, 100, 40, 40, "rgba(45, 45, 60, 0.65)", "#e2e8f0", "🌾 ASHINA SILVERGRASS FIELD (+6m)");
                this.drawZoneRect(ctx, -980, 240, 40, 40, "rgba(50, 20, 45, 0.65)", "#f472b6", "🌙 HUNTER'S DREAM LUNAR FLOWERBED (-2m)");
                this.drawZoneRect(ctx, -1000, -200, 40, 40, "rgba(70, 55, 10, 0.65)", "#facc15", "✨ ERDTREE THRONE OF RADAGON (+16m)");
                this.drawZoneRect(ctx, -1010, 340, 40, 40, "rgba(60, 40, 20, 0.65)", "#f97316", "🦁 LEYNDELL GODFREY TERRACE (+12m)");
                this.drawZoneRect(ctx, -1030, -400, 40, 40, "rgba(25, 30, 70, 0.65)", "#60a5fa", "🌓 CASTLE ENSIS TWIN MOON DAIS (+8m)");
                this.drawZoneRect(ctx, -1040, 460, 40, 40, "rgba(40, 35, 15, 0.65)", "#eab308", "🌻 SCADUTREE AVATAR BASIN (-10m)");
                this.drawZoneRect(ctx, -1120, -260, 40, 40, "rgba(50, 25, 10, 0.65)", "#f97316", "🔥 FARRON KEEP MAUSOLEUM (+8m)");
                this.drawZoneRect(ctx, -1140, -100, 40, 40, "rgba(65, 15, 15, 0.65)", "#ef4444", "🗡️ FARUM AZULA SANCTUM (+28m)");
                this.drawZoneRect(ctx, -1130, 120, 40, 40, "rgba(20, 35, 60, 0.65)", "#38bdf8", "⚔️ IRITHYLL PONTIFICAL DAIS (+18m)");
                this.drawZoneRect(ctx, -1160, 260, 40, 40, "rgba(70, 60, 15, 0.65)", "#fef08a", "🐺 GRAND CATHEDRAL ALTAR (+12m)");
                this.drawZoneRect(ctx, -1180, -380, 40, 40, "rgba(55, 30, 10, 0.65)", "#f97316", "🦉 HIRATA BLAZING CHAMBER (+6m)");
                this.drawZoneRect(ctx, -1200, 400, 40, 40, "rgba(20, 30, 65, 0.65)", "#60a5fa", "🌕 RAYA LUCARIA LIBRARY (+14m)");
                this.drawZoneRect(ctx, -1220, -200, 40, 40, "rgba(70, 10, 10, 0.65)", "#dc2626", "👹 ASHINA GATES IN FLAMES (+4m)");
                this.drawZoneRect(ctx, -1240, 520, 40, 40, "rgba(65, 15, 35, 0.65)", "#f43f5e", "🌸 RAUH SCARLET ROT PAVILION (-6m)");
                this.drawZoneRect(ctx, -1300, -200, 40, 40, "rgba(70, 50, 10, 0.65)", "#fbbf24", "👑 LEYNDELL THRONE OF OMENS (+20m)");
                this.drawZoneRect(ctx, -1320, -80, 40, 40, "rgba(60, 20, 65, 0.65)", "#a855f7", "🦋 USUI HALL OF ILLUSIONS (+10m)");
                this.drawZoneRect(ctx, -1340, 80, 40, 40, "rgba(15, 45, 70, 0.65)", "#38bdf8", "⚡ NOKSTELLA AINSEL BASIN (-14m)");
                this.drawZoneRect(ctx, -1360, 200, 40, 40, "rgba(50, 20, 70, 0.65)", "#7c3aed", "⚔️ OOLACILE COLOSSEUM (+5m)");
                this.drawZoneRect(ctx, -1380, -320, 40, 40, "rgba(25, 45, 80, 0.65)", "#60a5fa", "🌌 ALTAR OF DESPAIR (-16m)");
                this.drawZoneRect(ctx, -1400, 320, 40, 40, "rgba(65, 30, 10, 0.65)", "#f97316", "🏯 ASHINA CASTLE GATEFIELD (+8m)");
                this.drawZoneRect(ctx, -1420, -140, 40, 40, "rgba(70, 15, 15, 0.65)", "#ef4444", "⚡ DRAGON'S PIT CRAGS (+16m)");
                this.drawZoneRect(ctx, -1440, 440, 40, 40, "rgba(75, 10, 25, 0.65)", "#e11d48", "🌋 VOLCANO MANOR MAGMA CHAMBER (-12m)");
                // 8 Brand-New Outside Realm Expeditions (V69 Expansion)
                this.drawZoneRect(ctx, -1520, -220, 40, 40, "rgba(60, 20, 40, 0.65)", "#ec4899", "🌸 FOUNTAINHEAD VERMILION WATERWAY (+18m)");
                this.drawZoneRect(ctx, -1545, -80, 40, 40, "rgba(20, 40, 70, 0.65)", "#38bdf8", "❄️ CAINHURST FROZEN PARAPET (+14m)");
                this.drawZoneRect(ctx, -1570, 80, 40, 40, "rgba(25, 30, 80, 0.65)", "#818cf8", "🌙 MOONLIGHT ALTAR CATHEDRAL (+22m)");
                this.drawZoneRect(ctx, -1595, 220, 40, 40, "rgba(20, 20, 35, 0.65)", "#64748b", "🕯️ CATHEDRAL SUNKEN GRAVEYARD (-15m)");
                this.drawZoneRect(ctx, -1620, -320, 40, 40, "rgba(70, 50, 15, 0.65)", "#facc15", "☀️ ANOR LONDO DARK SUN TOMB (+12m)");
                this.drawZoneRect(ctx, -1645, 340, 40, 40, "rgba(40, 50, 15, 0.65)", "#84cc16", "🧪 SHADED CASTLE BRIAR MOAT (-8m)");
                this.drawZoneRect(ctx, -1670, -160, 40, 40, "rgba(60, 40, 20, 0.65)", "#fb923c", "🔔 BELL DEMON SANCTUM (+20m)");
                this.drawZoneRect(ctx, -1695, 460, 40, 40, "rgba(35, 15, 60, 0.65)", "#a855f7", "🌌 NOKSTELLA STARGAZER BASIN (-18m)");
                // 8 Brand-New Outside Realm Expeditions (V73 Expansion)
                this.drawZoneRect(ctx, -1765, -240, 40, 40, "rgba(75, 45, 10, 0.65)", "#fbbf24", "👑 LOTHRIC CASTLE THRONE ROOM (+24m)");
                this.drawZoneRect(ctx, -1795, 140, 40, 40, "rgba(20, 45, 75, 0.65)", "#38bdf8", "❄️ ARIAMIS SNOWY SANCTUARY (+16m)");
                this.drawZoneRect(ctx, -1825, -100, 40, 40, "rgba(65, 50, 15, 0.65)", "#facc15", "⚡ ASHINA CASTLE UPPER DOJO (+28m)");
                this.drawZoneRect(ctx, -1855, 300, 40, 40, "rgba(60, 15, 60, 0.65)", "#9333ea", "🌌 CAELID WAILING DUNES (-10m)");
                this.drawZoneRect(ctx, -1885, -360, 40, 40, "rgba(50, 30, 15, 0.65)", "#d97706", "🪦 OEDON TOMB GRAVEYARD (-6m)");
                this.drawZoneRect(ctx, -1915, 60, 40, 40, "rgba(70, 50, 15, 0.65)", "#f59e0b", "☀️ ANOR LONDO ROYAL CATHEDRAL (+22m)");
                this.drawZoneRect(ctx, -1945, -200, 40, 40, "rgba(30, 25, 60, 0.65)", "#6366f1", "🦅 LOST BASTILLE IRON RAMPART (+18m)");
                this.drawZoneRect(ctx, -1975, 420, 40, 40, "rgba(65, 45, 10, 0.65)", "#eab308", "🌪️ STORMVEIL GRAFTED COURTYARD (+12m)");
                // 8 Brand-New Outside Realm Expeditions (V74 Expansion)
                this.drawZoneRect(ctx, -2005, -260, 40, 40, "rgba(80, 40, 10, 0.65)", "#f59e0b", "☀️ KILN OF FIRST FLAME (+30m)");
                this.drawZoneRect(ctx, -2035, 120, 40, 40, "rgba(25, 10, 40, 0.65)", "#8b5cf6", "🌑 CHASM OF THE ABYSS (-22m)");
                this.drawZoneRect(ctx, -2065, -120, 40, 40, "rgba(10, 50, 70, 0.65)", "#38bdf8", "💎 CRYSTAL CAVE SEATH (+14m)");
                this.drawZoneRect(ctx, -2095, 280, 40, 40, "rgba(35, 35, 45, 0.65)", "#64748b", "🪦 UNTENDED GRAVES GUNDYR (-12m)");
                this.drawZoneRect(ctx, -2125, -380, 40, 40, "rgba(65, 50, 15, 0.65)", "#d97706", "🔔 UNDEAD CRYPT VELSTADT (-16m)");
                this.drawZoneRect(ctx, -2155, 40, 40, 40, "rgba(70, 20, 20, 0.65)", "#ef4444", "🕰️ ASTRAL CLOCKTOWER (+20m)");
                this.drawZoneRect(ctx, -2185, -220, 40, 40, "rgba(50, 20, 10, 0.65)", "#ea580c", "🐉 CALAMITY PEAK KALAMEET (+26m)");
                this.drawZoneRect(ctx, -2215, 390, 40, 40, "rgba(60, 15, 25, 0.65)", "#dc2626", "⚡ DEEPROOT FORTISSAX (-8m)");
                // 8 Brand-New Outside Realm Expeditions (V76 Expansion)
                this.drawZoneRect(ctx, -2245, -310, 40, 40, "rgba(50, 10, 10, 0.65)", "#ef4444", "💀 TOMB OF GIANTS NITO (-18m)");
                this.drawZoneRect(ctx, -2275, 160, 40, 40, "rgba(10, 50, 80, 0.65)", "#38bdf8", "💃 BOREAL DANCER PLAZA (+15m)");
                this.drawZoneRect(ctx, -2305, -140, 40, 40, "rgba(35, 10, 50, 0.65)", "#a855f7", "🖐️ FINGER RUINS METYR (-10m)");
                this.drawZoneRect(ctx, -2335, 310, 40, 40, "rgba(10, 45, 55, 0.65)", "#06b6d4", "🐎 STONE COFFIN FISSURE (-24m)");
                this.drawZoneRect(ctx, -2365, -420, 40, 40, "rgba(30, 50, 10, 0.65)", "#84cc16", "🐒 BODHISATTVA APE (+8m)");
                this.drawZoneRect(ctx, -2395, 70, 40, 40, "rgba(75, 60, 15, 0.65)", "#facc15", "✨ COSMIC GOLDEN SEA (+24m)");
                this.drawZoneRect(ctx, -2425, -250, 40, 40, "rgba(70, 25, 10, 0.65)", "#ea580c", "🌋 NIGHTMARE CATHEDRAL (+18m)");
                this.drawZoneRect(ctx, -2455, 440, 40, 40, "rgba(65, 15, 15, 0.65)", "#ef4444", "👹 SMELTING FURNACE (-14m)");
                // 8 Brand-New Outside Realm Expeditions (V79 Expansion)
                this.drawZoneRect(ctx, -2485, -180, 40, 40, "rgba(80, 25, 10, 0.65)", "#f97316", "🔥 FELL CALDERA (+32m)");
                this.drawZoneRect(ctx, -2515, 260, 40, 40, "rgba(75, 60, 15, 0.65)", "#facc15", "🦁 BELURAT STAGE (+12m)");
                this.drawZoneRect(ctx, -2545, -380, 40, 40, "rgba(10, 50, 80, 0.65)", "#38bdf8", "🪞 KING'S PASSAGE (-16m)");
                this.drawZoneRect(ctx, -2575, 140, 40, 40, "rgba(70, 25, 10, 0.65)", "#ea580c", "🦇 DREG HEAP KILN (-28m)");
                this.drawZoneRect(ctx, -2605, -480, 40, 40, "rgba(40, 15, 60, 0.65)", "#c084fc", "🐗 SCADUVIEW RIDGE (+20m)");
                this.drawZoneRect(ctx, -2635, 380, 40, 40, "rgba(65, 10, 10, 0.65)", "#ef4444", "🩸 NIGHTMARE BLOOM (+6m)");
                this.drawZoneRect(ctx, -2665, -220, 40, 40, "rgba(75, 50, 10, 0.65)", "#f59e0b", "👑 PROFANED CAPITAL (-20m)");
                this.drawZoneRect(ctx, -2695, 80, 40, 40, "rgba(70, 55, 15, 0.65)", "#eab308", "🛡️ LOTHRIC BRIDGE (+26m)");
                // 8 Brand-New Outside Realm Expeditions (V80 Expansion)
                this.drawZoneRect(ctx, -2725, -320, 40, 40, "rgba(50, 15, 70, 0.65)", "#a855f7", "🌌 DARK CHASM (-18m)");
                this.drawZoneRect(ctx, -2755, 240, 40, 40, "rgba(15, 60, 25, 0.65)", "#22c55e", "🐍 EARTHEN PEAK (+14m)");
                this.drawZoneRect(ctx, -2785, -120, 40, 40, "rgba(75, 45, 10, 0.65)", "#f59e0b", "🐺 GREAT BRIDGE (+28m)");
                this.drawZoneRect(ctx, -2815, 340, 40, 40, "rgba(75, 55, 15, 0.65)", "#eab308", "💀 WOLNIR ABYSS (-26m)");
                this.drawZoneRect(ctx, -2845, -420, 40, 40, "rgba(45, 60, 10, 0.65)", "#a3e635", "🐲 SUNKEN DEPTHS (-22m)");
                this.drawZoneRect(ctx, -2875, 160, 40, 40, "rgba(10, 50, 80, 0.65)", "#38bdf8", "🪷 SHRINE OF AMANA (+4m)");
                this.drawZoneRect(ctx, -2905, -220, 40, 40, "rgba(25, 45, 80, 0.65)", "#60a5fa", "❄️ HIGH WALL BOREAL (+32m)");
                this.drawZoneRect(ctx, -2935, 380, 40, 40, "rgba(70, 25, 10, 0.65)", "#f97316", "🌑 FORBIDDEN GRAVE (-10m)");
                // 8 Brand-New Outside Realm Expeditions (V81 Expansion)
                this.drawZoneRect(ctx, -2965, -340, 40, 40, "rgba(30, 25, 75, 0.65)", "#818cf8", "👑 NEW LONDO ABYSS (-32m)");
                this.drawZoneRect(ctx, -2995, 260, 40, 40, "rgba(80, 25, 10, 0.65)", "#f97316", "🕷️ BLIGHTTOWN WEB (-24m)");
                this.drawZoneRect(ctx, -3025, -140, 40, 40, "rgba(75, 15, 20, 0.65)", "#ef4444", "🩸 OLD YHARNAM (+16m)");
                this.drawZoneRect(ctx, -3055, 360, 40, 40, "rgba(15, 55, 95, 0.65)", "#38bdf8", "🌕 MOONSIDE LAKE (+2m)");
                this.drawZoneRect(ctx, -3085, -280, 40, 40, "rgba(35, 55, 20, 0.65)", "#a3e635", "🐉 CONSUMED GARDEN (-18m)");
                this.drawZoneRect(ctx, -3115, 180, 40, 40, "rgba(80, 20, 15, 0.65)", "#ef4444", "🔥 MOLTEN FOUNDRY (-28m)");
                this.drawZoneRect(ctx, -3145, -380, 40, 40, "rgba(10, 60, 80, 0.65)", "#06b6d4", "⚡ YAHAR'GUL BASIN (-12m)");
                this.drawZoneRect(ctx, -3175, 280, 40, 40, "rgba(75, 70, 20, 0.65)", "#fde047", "🗡️ ENIR-ILIM TERRACE (+44m)");
                // 8 Brand-New Outside Realm Expeditions (V82 Expansion)
                this.drawZoneRect(ctx, -3205, -320, 40, 40, "rgba(45, 15, 30, 0.65)", "#f43f5e", "🩸 YAHAR'GUL ADVENT (-16m)");
                this.drawZoneRect(ctx, -3235, 260, 40, 40, "rgba(85, 25, 10, 0.65)", "#fb923c", "🔥 DEMON MAGMA RIFT (-30m)");
                this.drawZoneRect(ctx, -3265, -220, 40, 40, "rgba(75, 15, 15, 0.65)", "#ef4444", "🐎 UNDEAD PURGATORY (+8m)");
                this.drawZoneRect(ctx, -3295, 340, 40, 40, "rgba(10, 60, 95, 0.65)", "#38bdf8", "🦋 MOONLIGHT BRIDGE (+24m)");
                this.drawZoneRect(ctx, -3325, -160, 40, 40, "rgba(80, 25, 10, 0.65)", "#f97316", "👑 SMOULDERING PYRE (-22m)");
                this.drawZoneRect(ctx, -3355, 190, 40, 40, "rgba(55, 45, 15, 0.65)", "#eab308", "🌳 PIT OF HOLLOWS (-8m)");
                this.drawZoneRect(ctx, -3385, -360, 40, 40, "rgba(20, 40, 80, 0.65)", "#60a5fa", "🐺 DEBATE PARLOR (+14m)");
                this.drawZoneRect(ctx, -3415, 280, 40, 40, "rgba(35, 20, 75, 0.65)", "#c084fc", "🌌 ASTRAL PATIO (+36m)");
                // 8 Brand-New Outside Realm Expeditions (V83 Expansion)
                this.drawZoneRect(ctx, -3445, -320, 40, 40, "rgba(40, 45, 60, 0.65)", "#facc15", "⚙️ SEN'S BATTLEMENT (+48m)");
                this.drawZoneRect(ctx, -3475, 260, 40, 40, "rgba(20, 50, 75, 0.65)", "#38bdf8", "❄️ ARIAMIS SNOWDRIFT (+6m)");
                this.drawZoneRect(ctx, -3505, -220, 40, 40, "rgba(45, 20, 55, 0.65)", "#a855f7", "🕯️ HEMWICK GRAVEYARD (-14m)");
                this.drawZoneRect(ctx, -3535, 340, 40, 40, "rgba(80, 35, 10, 0.65)", "#f97316", "👑 PROFANED SUNKEN THRONE (-28m)");
                this.drawZoneRect(ctx, -3565, -160, 40, 40, "rgba(30, 25, 70, 0.65)", "#6366f1", "🕯️ DEEP CLEANSING CHAPEL (-4m)");
                this.drawZoneRect(ctx, -3595, 190, 40, 40, "rgba(75, 20, 20, 0.65)", "#ef4444", "🐉 DRAGON-AERIE CLOUD PEAK (+52m)");
                this.drawZoneRect(ctx, -3625, -360, 40, 40, "rgba(85, 20, 35, 0.65)", "#e11d48", "🌋 GIANTS FROZEN PLATEAU (+18m)");
                this.drawZoneRect(ctx, -3655, 280, 40, 40, "rgba(80, 15, 35, 0.65)", "#f43f5e", "🌺 HALIGTREE ROT SANCTUARY (-32m)");
                // 8 Brand-New Outside Realm Expeditions (V84 Expansion)
                this.drawZoneRect(ctx, -3685, -320, 40, 40, "rgba(20, 45, 60, 0.65)", "#f59e0b", "🛡️ HEIDE'S BASILICA (+22m)");
                this.drawZoneRect(ctx, -3715, 240, 40, 40, "rgba(50, 15, 20, 0.65)", "#ef4444", "🐐 LOWER BURG COBBLE (-16m)");
                this.drawZoneRect(ctx, -3745, -260, 40, 40, "rgba(45, 15, 65, 0.65)", "#a855f7", "🔮 SAGE CRUCIFIXION (+8m)");
                this.drawZoneRect(ctx, -3775, 310, 40, 40, "rgba(65, 25, 10, 0.65)", "#f97316", "🦁 CASTLE MORNE PYRE (-6m)");
                this.drawZoneRect(ctx, -3805, -180, 40, 40, "rgba(15, 45, 55, 0.65)", "#06b6d4", "⛓️ SINNER'S WATER PRISON (-34m)");
                this.drawZoneRect(ctx, -3835, 210, 40, 40, "rgba(75, 15, 25, 0.65)", "#e11d48", "🦎 MAGMA WYRM PRECIPICE (+38m)");
                this.drawZoneRect(ctx, -3865, -320, 40, 40, "rgba(15, 35, 75, 0.65)", "#38bdf8", "🏛️ SIOFRA AQUEDUCT (-38m)");
                this.drawZoneRect(ctx, -3895, 270, 40, 40, "rgba(65, 50, 15, 0.65)", "#facc15", "🦛 SCADUTREE CHURCH (+28m)");
                // 8 Brand-New Outside Realm Expeditions (V85 Expansion)
                this.drawZoneRect(ctx, -3975, -320, 40, 40, "rgba(15, 30, 50, 0.65)", "#06b6d4", "👑 UNDEAD CRYPT THRONE (-28m)");
                this.drawZoneRect(ctx, -4005, 240, 40, 40, "rgba(25, 45, 70, 0.65)", "#38bdf8", "🦅 OOLACILE SANCTUARY (+14m)");
                this.drawZoneRect(ctx, -4035, -260, 40, 40, "rgba(45, 15, 65, 0.65)", "#a855f7", "🌌 MENSIS SPIRAL LOFT (+32m)");
                this.drawZoneRect(ctx, -4065, 310, 40, 40, "rgba(20, 40, 65, 0.65)", "#93c5fd", "🐺 PAINTING GRAVETENDER (-18m)");
                this.drawZoneRect(ctx, -4095, -180, 40, 40, "rgba(40, 15, 50, 0.65)", "#d946ef", "📿 SQUALID DRAGON SANCTUM (-42m)");
                this.drawZoneRect(ctx, -4125, 210, 40, 40, "rgba(65, 50, 15, 0.65)", "#facc15", "📜 ALL-KNOWING LIBRARY (+24m)");
                this.drawZoneRect(ctx, -4155, -320, 40, 40, "rgba(15, 45, 75, 0.65)", "#67e8f9", "🐯 FRIGID BLIZZARD WASTE (-32m)");
                this.drawZoneRect(ctx, -4185, 270, 40, 40, "rgba(75, 35, 10, 0.65)", "#f97316", "🐲 ARCHDRAGON BELL PEAK (+44m)");
                // 8 Brand-New Outside Realm Expeditions (V86 Expansion)
                this.drawZoneRect(ctx, -4215, -320, 40, 40, "rgba(15, 45, 75, 0.65)", "#38bdf8", "🦌 SIOFRA ANCESTRAL WOODS (-48m)");
                this.drawZoneRect(ctx, -4245, 240, 40, 40, "rgba(25, 40, 60, 0.65)", "#22d3ee", "🦅 GHOSTFLAME VALE PYRE (+38m)");
                this.drawZoneRect(ctx, -4275, -260, 40, 40, "rgba(65, 45, 15, 0.65)", "#f59e0b", "🎭 CURSEBLADE LABYRINTH (-16m)");
                this.drawZoneRect(ctx, -4305, 310, 40, 40, "rgba(65, 55, 15, 0.65)", "#facc15", "⚡ FOG RIFT DEATH CRYPT (-36m)");
                this.drawZoneRect(ctx, -4335, -180, 40, 40, "rgba(50, 30, 15, 0.65)", "#fde047", "🕯️ DARKLIGHT INQUISITOR (-24m)");
                this.drawZoneRect(ctx, -4365, 210, 40, 40, "rgba(45, 15, 65, 0.65)", "#c084fc", "🌌 MANUS METYR CATHEDRAL (+28m)");
                this.drawZoneRect(ctx, -4395, -320, 40, 40, "rgba(15, 55, 50, 0.65)", "#5eead4", "🛶 WYNDHAM SPECTRAL FEN (-14m)");
                this.drawZoneRect(ctx, -4425, 270, 40, 40, "rgba(65, 15, 30, 0.65)", "#e11d48", "⚔️ BESTIAL SANCTUM PLAZA (+46m)");
            }

            // 3. Draw All World Pins
            const items = this.getAllWorldItems();
            items.forEach(item => {
                const s = this.worldToScreen(item.x, item.z);
                if (s.x < -30 || s.x > w + 30 || s.y < -30 || s.y > h + 30) return;

                const isHovered = this.hoveredItem && this.hoveredItem.id === item.id;
                const pinRadius = isHovered ? 8 : (item.type === 'boss' ? 7 : 5);

                // Glow ring on hover or current
                if (isHovered || item.isCurrent) {
                    ctx.save();
                    ctx.strokeStyle = item.color;
                    ctx.lineWidth = 2.5;
                    ctx.shadowColor = item.color;
                    ctx.shadowBlur = 14;
                    ctx.beginPath();
                    ctx.arc(s.x, s.y, pinRadius + 4, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.restore();
                }

                // Core Pin
                ctx.fillStyle = item.color;
                ctx.beginPath();
                ctx.arc(s.x, s.y, pinRadius, 0, Math.PI * 2);
                ctx.fill();

                // Border
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1;
                ctx.stroke();

                // Small icon or text if zoomed in
                if (this.scale > 2.2 || isHovered || item.type === 'boss' || item.type === 'bonfire') {
                    ctx.font = '11px sans-serif';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(item.icon, s.x, s.y - 12);
                }

                if (isHovered || (this.scale > 3.4 && (item.type === 'boss' || item.type === 'bonfire'))) {
                    ctx.fillStyle = '#fff3a8';
                    ctx.font = 'bold 9px "Cinzel", serif';
                    ctx.textAlign = 'center';
                    ctx.fillText(item.name.slice(0, 22), s.x, s.y + 14);
                }
            });

            // 4. Draw Live Player Marker
            if (this.game && this.game.playerMesh) {
                const p = this.game.playerMesh.position;
                const rotY = this.game.playerMesh.rotation.y;
                const s = this.worldToScreen(p.x, p.z);

                // View heading cone (FOV 60 deg)
                ctx.save();
                ctx.translate(s.x, s.y);
                ctx.rotate(-rotY);

                const grad = ctx.createRadialGradient(0, 0, 4, 0, 28, 32);
                grad.addColorStop(0, 'rgba(0, 229, 255, 0.45)');
                grad.addColorStop(1, 'rgba(0, 229, 255, 0)');
                ctx.fillStyle = grad;

                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.arc(0, 0, 32, Math.PI / 2 - 0.5, Math.PI / 2 + 0.5);
                ctx.closePath();
                ctx.fill();

                // Player Triangle Pointer
                ctx.fillStyle = '#00e5ff';
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1.5;
                ctx.shadowColor = '#00e5ff';
                ctx.shadowBlur = 10;

                ctx.beginPath();
                ctx.moveTo(0, 10);
                ctx.lineTo(-6, -6);
                ctx.lineTo(0, -3);
                ctx.lineTo(6, -6);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                ctx.restore();

                // Pulsing Player Halo
                const pulse = Math.sin(Date.now() * 0.006) * 3;
                ctx.strokeStyle = 'rgba(0, 229, 255, 0.8)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(s.x, s.y, 10 + pulse, 0, Math.PI * 2);
                ctx.stroke();

                // Label
                ctx.fillStyle = '#00e5ff';
                ctx.font = 'bold 10px monospace';
                ctx.textAlign = 'center';
                ctx.fillText(`YOU [${p.x.toFixed(1)}, ${p.z.toFixed(1)}]`, s.x, s.y + 18);
            }
        }

        drawZoneRect(ctx, wx, wz, ww, wh, fill, stroke, label) {
            const p1 = this.worldToScreen(wx, wz);
            const p2 = this.worldToScreen(wx + ww, wz + wh);
            const w = p2.x - p1.x;
            const h = p2.y - p1.y;

            ctx.fillStyle = fill;
            ctx.fillRect(p1.x, p1.y, w, h);

            ctx.strokeStyle = stroke;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(p1.x, p1.y, w, h);

            if (this.scale > 1.2) {
                ctx.fillStyle = stroke;
                ctx.font = 'bold 10px "Cinzel", serif';
                ctx.textAlign = 'left';
                ctx.fillText(label, p1.x + 8, p1.y + 16);
            }
        }
    }

    // Global UI helpers
    window.DarkSoulsDevMap = DarkSoulsDevMap;

    window.openDevMapModal = function() {
        if (!window.devMapInstance && window.game) {
            window.devMapInstance = new DarkSoulsDevMap(window.game);
        }
        if (window.devMapInstance) {
            window.devMapInstance.open();
        }
    };

    window.closeDevMapModal = function() {
        if (window.devMapInstance) {
            window.devMapInstance.close();
        }
    };

    window.toggleDevMapModal = function() {
        if (window.devMapInstance && window.devMapInstance.isOpen) {
            window.closeDevMapModal();
        } else {
            window.openDevMapModal();
        }
    };

    window.setDevMapLayer = function(layer, checkbox) {
        if (!window.devMapInstance) return;
        window.devMapInstance.layers[layer] = checkbox.checked;
        window.devMapInstance.render();
    };

    window.filterDevMapElevation = function(elev) {
        if (!window.devMapInstance) return;
        window.devMapInstance.elevationFilter = elev;
        document.querySelectorAll('.dev-map-elev-btn').forEach(btn => {
            const match = btn.getAttribute('data-elev') === elev;
            btn.classList.toggle('active', match);
            btn.style.boxShadow = match ? '0 0 10px rgba(0,229,255,0.6)' : 'none';
        });
        window.devMapInstance.render();
    };

    window.onDevMapSearchInput = function(query) {
        if (!window.devMapInstance) return;
        window.devMapInstance.searchQuery = (query || '').toLowerCase().trim();
        window.devMapInstance.render();
    };

    window.devMapZoom = function(factor) {
        if (window.devMapInstance) {
            window.devMapInstance.zoom(factor);
        }
    };

    window.devMapCenterPlayer = function() {
        if (window.devMapInstance) {
            window.devMapInstance.centerOnPlayer();
        }
    };

    window.devMapResetView = function() {
        if (window.devMapInstance) {
            window.devMapInstance.resetView();
        }
    };

    window.addEventListener('DOMContentLoaded', () => {
        if (window.game) {
            window.devMapInstance = new DarkSoulsDevMap(window.game);
        }
    });
})();
