        const API_BASE = '/api'; // Caddy proxy sẽ chuyển /api vào web-admin:3000
        let currentToken = localStorage.getItem('nso_admin_token') || '';
        let itemPage = 1;
        let playerPage = 1;
        let mapDict = {};

        function escapeHtml(val) {
            return String(val ?? '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }

        // Load Maps on init
        async function loadMaps() {
            try {
                const res = await apiCall('/maps');
                res.forEach(m => mapDict[m.id] = m.name);
            } catch(e) {}
        }

        function initAdminData() {
            loadMaps();
            loadStats();
            loadItemDict();
        }

        // Init
        if (currentToken) {
            document.getElementById('authOverlay').style.display = 'none';
            initAdminData();
        }

        function login() {
            const tk = document.getElementById('adminPassword').value.trim();
            if(!tk) return;
            currentToken = tk;
            localStorage.setItem('nso_admin_token', tk);
            document.getElementById('authOverlay').style.display = 'none';
            initAdminData();
        }

        function logout() {
            localStorage.removeItem('nso_admin_token');
            currentToken = '';
            document.getElementById('authOverlay').style.display = 'flex';
        }

        // Fetch wrapper
        async function apiCall(endpoint, method = 'GET', body = null) {
            const headers = { 'Authorization': `Bearer ${currentToken}` };
            if(body) headers['Content-Type'] = 'application/json';
            const opts = { method, headers };
            if(body) opts.body = JSON.stringify(body);
            
            try {
                const res = await fetch(`${API_BASE}${endpoint}`, opts);
                const data = await res.json();
                if(res.status === 401) { logout(); throw new Error("Sai mật khẩu Admin!"); }
                if(!res.ok) throw new Error(data.error || 'Lỗi server');
                return data;
            } catch (err) {
                showToast('Lỗi', err.message, 'red');
                throw err;
            }
        }

        // Navigation
        function showSection(id) {
            document.querySelectorAll('.section-content').forEach(el => el.classList.remove('active'));
            document.getElementById(id).classList.add('active');
            
            // Update active nav button styles
            document.querySelectorAll('.nav-btn').forEach(el => {
                el.classList.remove('bg-blue-600', 'text-white', 'shadow-md', 'shadow-blue-500/20');
                el.classList.add('text-gray-400');
            });
            const activeBtn = document.getElementById(`nav-${id}`);
            activeBtn.classList.add('bg-blue-600', 'text-white', 'shadow-md', 'shadow-blue-500/20');
            activeBtn.classList.remove('text-gray-400');

            const titles = { dashboard: 'Bảng Điều Khiển', users: 'Quản lý Tài Khoản', players: 'Quản lý Nhân Vật', clans: 'Quản lý Gia Tộc', items: 'Từ Điển ID Vật Phẩm', giftcodes: 'Quản Lý Giftcode', settings: 'Cài Đặt Hệ Thống' };
            document.getElementById('pageTitle').innerText = titles[id];

            if(id === 'users') loadUsers();
            if(id === 'dashboard') loadStats();
            if(id === 'players') loadPlayers();
            if(id === 'clans') loadClans();
            if(id === 'items') searchItems();
            if(id === 'giftcodes') loadGiftcodes();
            if(id === 'settings') loadConfig();
        }

        // Stats
        async function loadStats() {
            try {
                const data = await apiCall('/stats');
                document.getElementById('stat-users').innerText = data.users;
                document.getElementById('stat-players').innerText = data.players;
                document.getElementById('stat-online').innerText = data.online;
            } catch(e) {}
        }

        // Users
        window.usersList = [];
        function openBuffMoneyModalSafe(id) {
            const u = window.usersList.find(x => x.id === id);
            if (u) openBuffMoneyModal(u.id, u.username);
        }

        async function loadUsers() {
            const tbody = document.getElementById('usersTableBody');
            tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-center">Đang tải...</td></tr>';
            try {
                const users = await apiCall('/users');
                window.usersList = users;
                tbody.innerHTML = '';
                users.forEach(u => {
                    const statusBadge = u.status === 1 ? '<span class="px-2 py-1 bg-red-500/20 text-red-400 rounded text-xs border border-red-500/30">Bị Khoá</span>' : '<span class="px-2 py-1 bg-green-500/20 text-green-400 rounded text-xs border border-green-500/30">Bình thường</span>';
                    tbody.innerHTML += `
                        <tr class="hover:bg-dark-700/50 transition-colors">
                            <td class="p-4">${Number(u.id)}</td>
                            <td class="p-4 font-bold text-blue-400">${escapeHtml(u.username)}</td>
                            <td class="p-4 text-yellow-400 font-semibold">${Number(u.luong || 0).toLocaleString()}</td>
                            <td class="p-4 text-gray-300 font-semibold">${Number(u.coin || 0).toLocaleString()}</td>
                            <td class="p-4">${statusBadge}</td>
                            <td class="p-4 text-right space-x-2">
                                <button onclick="unstuckUser(${Number(u.id)})" class="text-yellow-400 hover:text-yellow-300 p-2 text-sm bg-yellow-500/10 rounded border border-yellow-500/20" title="Kích kẹt tài khoản"><i class="fas fa-bolt"></i></button>
                                <button onclick="openBuffMoneyModalSafe(${Number(u.id)})" class="text-blue-400 hover:text-blue-300 p-2 text-sm bg-blue-500/10 rounded border border-blue-500/20"><i class="fas fa-coins"></i> Buff</button>
                            </td>
                        </tr>
                    `;
                });
            } catch(e) {}
        }

        function openPlayerModalSafe(id) {
            const p = (window.playersList || []).find(x => x.id === id);
            if (p) openPlayerModal(p.id, p.name);
        }

        // Players
        async function loadPlayers() {
            const search = document.getElementById('searchPlayer').value;
            const tbody = document.getElementById('playersTableBody');
            tbody.innerHTML = '<tr><td colspan="6" class="p-8 text-center text-gray-500"><i class="fas fa-spinner fa-spin mr-2"></i>Đang tải...</td></tr>';
            try {
                const res = await apiCall(`/players?q=${encodeURIComponent(search)}&page=${playerPage}`);
                const players = res.data;
                const total = res.total;
                
                if (players.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="6" class="p-8 text-center text-gray-500">Không tìm thấy nhân vật nào</td></tr>';
                    document.getElementById('playerPaginationInfo').innerText = `Không có dữ liệu`;
                    return;
                }
                
                window.playersList = players; // Save globally for modals
                
                tbody.innerHTML = '';
                players.forEach(p => {
                    let mapId = p.mapData && p.mapData[0] !== undefined ? p.mapData[0] : -1;
                    let mapName = mapDict[mapId] ? mapDict[mapId] : `Map ${mapId}`;
                    
                    tbody.innerHTML += `
                        <tr class="hover:bg-dark-700/50 transition-colors">
                            <td class="p-4">${Number(p.id)}</td>
                            <td class="p-4 font-bold text-purple-400">${escapeHtml(p.name)} <br><span class="text-xs text-gray-500 font-normal">(Túi: ${Number(p.bagCount)} món)</span></td>
                            <td class="p-4 text-gray-400">${escapeHtml(p.username)}</td>
                            <td class="p-4">
                                <div class="text-yellow-400 font-semibold text-sm">Xu: ${Number(p.xu || 0).toLocaleString()}</div>
                                <div class="text-gray-300 font-semibold text-sm">Yên: ${Number(p.yen || 0).toLocaleString()}</div>
                            </td>
                            <td class="p-4">
                                <div class="font-bold">Lv.${Number(p.level || 0)} <span class="text-xs font-normal text-gray-400">(Phái: ${Number(p.class || 0)})</span></div>
                                <div class="text-xs text-green-400 mt-1"><i class="fas fa-map-marker-alt mr-1"></i> ${escapeHtml(mapName)}</div>
                            </td>
                            <td class="p-4 text-right whitespace-nowrap">
                                <button onclick="openTaskModalSafe(${Number(p.id)})" class="bg-pink-900/40 hover:bg-pink-900/80 text-pink-400 px-3 py-2 rounded transition-colors mr-2" title="Sửa Nhiệm Vụ"><i class="fas fa-flag"></i></button>
                                <button onclick="openPlayerModalSafe(${Number(p.id)})" class="bg-purple-600/20 text-purple-400 hover:bg-purple-600/40 border border-purple-500/30 px-3 py-1 rounded transition-colors"><i class="fas fa-magic mr-1"></i> Quản Lý</button>
                            </td>
                        </tr>
                    `;
                });
                
                document.getElementById('playerPaginationInfo').innerText = `Trang ${playerPage} (Tổng: ${total} NV)`;
            } catch (err) {
                tbody.innerHTML = '<tr><td colspan="6" class="p-8 text-center text-red-500">Lỗi khi tải dữ liệu</td></tr>';
            }
        }
        
        function changePlayerPage(delta) {
            if (playerPage + delta < 1) return;
            playerPage += delta;
            loadPlayers();
        }

        // Task & Modals
        function openTaskModalSafe(id) {
            const p = window.playersList.find(player => player.id === id);
            if(p) {
                document.getElementById('taskPlayerName').textContent = p.name;
                document.getElementById('taskIdPlayer').value = p.id;
                document.getElementById('taskIdVal').value = p.taskId || 0;
                let index = 0;
                try {
                    if (p.taskStr && p.taskStr !== 'null') {
                        const taskObj = JSON.parse(p.taskStr);
                        index = taskObj.index || 0;
                    }
                } catch(e) {}
                document.getElementById('taskIndexVal').value = index;
                openModal('modalTask');
            }
        }

        function openTaskModal(name, id, taskId, taskStr) {
            document.getElementById('taskPlayerName').textContent = name;
            document.getElementById('taskIdPlayer').value = id;
            document.getElementById('taskIdVal').value = taskId;
            let index = 0;
            try {
                if (taskStr && taskStr !== 'null') {
                    const taskObj = JSON.parse(taskStr);
                    index = taskObj.index || 0;
                }
            } catch(e) {}
            document.getElementById('taskIndexVal').value = index;
            openModal('modalTask');
        }

        async function submitTask(e) {
            e.preventDefault();
            const id = document.getElementById('taskIdPlayer').value;
            const taskId = document.getElementById('taskIdVal').value;
            const taskIndex = document.getElementById('taskIndexVal').value;
            
            // Build task string for the new update-task API
            const taskStr = JSON.stringify({
                id: parseInt(taskId) || 0,
                index: parseInt(taskIndex) || 0,
                count: 0
            });

            try {
                const res = await apiCall('/players/update-task', 'POST', { id, taskId, taskStr });
                showToast('Thành công', res.message || 'Đã cập nhật nhiệm vụ');
                closeModal('modalTask');
                loadPlayers();
            } catch(err) {
                showToast('Lỗi', err.message, 'red');
            }
        }

        function openBuffMoneyModal(id, username) {
            document.getElementById('buffUserId').value = id;
            document.getElementById('buffUserLabel').innerText = username;
            document.getElementById('buffLuong').value = 0;
            document.getElementById('buffCoin').value = 0;
            const modal = document.getElementById('modalUserMoney');
            modal.classList.remove('hidden');
            setTimeout(() => {
                modal.classList.remove('opacity-0');
                document.getElementById('modalUserMoneyContent').classList.remove('scale-95');
            }, 10);
        }

        function openPlayerModal(id, name) {
            document.getElementById('buffPlayerId').value = id;
            document.getElementById('buffPlayerNameLabel').innerText = name;
            document.getElementById('buffXu').value = 0;
            document.getElementById('buffYen').value = 0;
            document.getElementById('buffItemId').value = '';
            document.getElementById('buffItemQty').value = 1;
            document.getElementById('buffLevel').value = 0;
            document.getElementById('buffExp').value = 0;
            switchPlayerTab('money');
            const modal = document.getElementById('modalPlayer');
            modal.classList.remove('hidden');
            setTimeout(() => {
                modal.classList.remove('opacity-0');
                document.getElementById('modalPlayerContent').classList.remove('scale-95');
            }, 10);
        }

        function openCreateUserModal() {
            document.getElementById('newUsername').value = '';
            document.getElementById('newPassword').value = '';
            const modal = document.getElementById('modalCreateUser');
            modal.classList.remove('hidden');
            setTimeout(() => {
                modal.classList.remove('opacity-0');
                document.getElementById('modalCreateUserContent').classList.remove('scale-95');
            }, 10);
        }

        function openModal(modalId) {
            const modal = document.getElementById(modalId);
            modal.classList.remove('hidden');
            setTimeout(() => {
                modal.classList.remove('opacity-0');
                const content = document.getElementById(modalId + 'Content') || modal.querySelector('div');
                if(content) content.classList.remove('scale-95');
            }, 10);
        }

        function closeModal(modalId) {
            const modal = document.getElementById(modalId);
            const content = document.getElementById(modalId + 'Content') || modal.querySelector('div');
            modal.classList.add('opacity-0');
            if(content) content.classList.add('scale-95');
            setTimeout(() => modal.classList.add('hidden'), 300);
        }

        function switchPlayerTab(tab) {
            const tabs = ['money', 'item', 'explevel', 'bag', 'honor'];
            tabs.forEach(t => {
                if (t === tab) {
                    document.getElementById(`tab-${t}`).classList.remove('hidden');
                    document.getElementById(`tab-btn-${t}`).className = 'flex-1 py-2 px-2 text-sm font-semibold border-b-2 border-purple-500 text-purple-400 transition-colors';
                } else {
                    document.getElementById(`tab-${t}`).classList.add('hidden');
                    document.getElementById(`tab-btn-${t}`).className = 'flex-1 py-2 px-2 text-sm font-semibold border-b-2 border-transparent text-gray-400 hover:text-white transition-colors';
                }
            });
        }

        // Submits
        async function submitUserMoney() {
            const id = document.getElementById('buffUserId').value;
            const luong = parseInt(document.getElementById('buffLuong').value) || 0;
            const coin = parseInt(document.getElementById('buffCoin').value) || 0;
            try {
                const data = await apiCall('/users/add-money', 'POST', { id, luong, coin });
                showToast('Thành công', data.message);
                closeModal('modalUserMoney');
                loadUsers();
            } catch(e) {}
        }

        async function submitPlayerMoney() {
            const id = document.getElementById('buffPlayerId').value;
            const xu = parseInt(document.getElementById('buffXu').value) || 0;
            const yen = parseInt(document.getElementById('buffYen').value) || 0;
            try {
                const data = await apiCall('/players/add-money', 'POST', { id, xu, yen });
                showToast('Thành công', data.message);
                closeModal('modalPlayer');
                loadPlayers();
            } catch(e) {}
        }

        async function submitPlayerExpLevel() {
            const id = document.getElementById('buffPlayerId').value;
            const level = parseInt(document.getElementById('buffLevel').value) || 0;
            const exp = parseInt(document.getElementById('buffExp').value) || 0;
            try {
                const data = await apiCall('/players/add-exp-level', 'POST', { id, level, exp });
                showToast('Thành công', data.message);
                closeModal('modalPlayer');
                loadPlayers();
            } catch(e) {}
        }

        async function submitPlayerHonorPoints() {
            const id = document.getElementById('buffPlayerId').value;
            const point = parseInt(document.getElementById('buffHonorPoint').value) || 0;
            try {
                const data = await apiCall('/players/add-honor-points', 'POST', { id, point });
                showToast('Thành công', data.message);
                closeModal('modalPlayer');
            } catch(e) {}
        }

        async function submitCreateUser() {
            const username = document.getElementById('newUsername').value;
            const password = document.getElementById('newPassword').value;
            try {
                const data = await apiCall('/users/create', 'POST', { username, password });
                showToast('Thành công', data.message);
                closeModal('modalCreateUser');
                loadUsers();
            } catch(e) {}
        }

        async function submitPlayerItem() {
            const id = document.getElementById('buffPlayerId').value;
            const itemId = document.getElementById('buffItemId').value;
            const qty = parseInt(document.getElementById('buffItemQty').value) || 1;
            const upgrade = parseInt(document.getElementById('buffItemUpgrade').value) || 0;
            const sys = parseInt(document.getElementById('buffItemSys').value) || 0;
            const isLock = document.getElementById('buffItemLock').checked;
            
            if(!itemId) {
                showToast('Lỗi', 'Vui lòng nhập ID vật phẩm', 'red');
                return;
            }
            try {
                const data = await apiCall('/players/add-item', 'POST', { id, itemId, quantity: qty, isLock, upgrade, sys });
                showToast('Thành công', data.message);
                closeModal('modalPlayer');
                loadPlayers();
            } catch(e) {}
        }

        async function submitClearBag() {
            if(!confirm('Bạn có chắc chắn muốn xoá sạch hành trang của nhân vật này không? Hành động này không thể hoàn tác!')) return;
            const id = document.getElementById('buffPlayerId').value;
            try {
                const data = await apiCall('/players/clear-bag', 'POST', { id });
                showToast('Thành công', data.message);
                closeModal('modalPlayer');
                loadPlayers();
            } catch(e) {}
        }

        async function submitSetBagSize() {
            const id = document.getElementById('buffPlayerId').value;
            const size = document.getElementById('buffBagSize').value;
            try {
                const data = await apiCall('/players/set-bag-size', 'POST', { id, size });
                showToast('Thành công', data.message);
                closeModal('modalPlayer');
                loadPlayers();
            } catch(e) {}
        }

        async function submitPlayerPoints() {
            const id = document.getElementById('buffPlayerId').value;
            const point = document.getElementById('buffPlayerPoint').value || 0;
            const spoint = document.getElementById('buffPlayerSPoint').value || 0;
            if(point == 0 && spoint == 0) return showToast('Lỗi', 'Nhập ít nhất 1 loại điểm để cộng', 'red');
            try {
                const data = await apiCall('/players/add-points', 'POST', { id, point, spoint });
                showToast('Thành công', data.message);
                closeModal('modalPlayer');
                loadPlayers();
            } catch(e) {}
        }

        function showToast(title, msg, color = 'green') {
            const toast = document.getElementById('toast');
            document.getElementById('toastTitle').innerText = title;
            document.getElementById('toastMsg').innerText = msg;
            
            toast.className = `toast fixed bottom-6 right-6 glass-panel border-l-4 border-${color}-500 p-4 rounded-xl shadow-2xl flex items-center z-50`;
            toast.children[0].className = `bg-${color}-500/20 p-2 rounded-full mr-3`;
            toast.children[0].innerHTML = `<i class="fas fa-${color==='green'?'check':'times'} text-${color}-500"></i>`;
            
            toast.classList.add('show');
            setTimeout(() => toast.classList.remove('show'), 3000);
        }

        // --- Items & Giftcodes APIs ---

        let currentItemPage = 1;
        window.itemsList = [];

        function openGiftItemModalSafe(id) {
            const it = window.itemsList.find(x => x.id === id);
            if (it) openGiftItemModal(it.id, it.name);
        }

        async function searchItems(page = 1) {
            currentItemPage = page;
            const search = document.getElementById('searchItemInput').value;
            const category = document.getElementById('itemDictCategory') ? document.getElementById('itemDictCategory').value : '';
            const tbody = document.getElementById('itemsTableBody');
            tbody.innerHTML = '<tr><td colspan="4" class="p-4 text-center text-gray-500">Đang tải...</td></tr>';
            try {
                const res = await apiCall(`/items?search=${encodeURIComponent(search)}&category=${encodeURIComponent(category)}&page=${page}&limit=50`);
                window.itemsList = res.data || [];
                tbody.innerHTML = '';
                if(res.data.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="4" class="p-4 text-center text-gray-500">Không tìm thấy vật phẩm</td></tr>';
                    document.getElementById('itemPageInfo').innerText = `Không có dữ liệu`;
                    return;
                }
                res.data.forEach(i => {
                    tbody.innerHTML += `
                        <tr class="hover:bg-dark-700/50 transition-colors group cursor-pointer" onclick="openGiftItemModalSafe(${Number(i.id)})">
                            <td class="p-4 font-mono font-bold text-yellow-400" title="Nhấn để Tặng Đồ">${Number(i.id)} <i class="fas fa-gift opacity-0 group-hover:opacity-100 text-xs ml-1 transition-opacity"></i></td>
                            <td class="p-4 font-semibold text-white">${escapeHtml(i.name)}</td>
                            <td class="p-4 text-gray-400">Lv.${Number(i.level || 0)}</td>
                            <td class="p-4 text-gray-400 text-sm break-words">${escapeHtml(i.description)}</td>
                        </tr>
                    `;
                });
                
                const totalPages = Math.ceil(res.total / 50);
                document.getElementById('itemPageInfo').innerText = `Trang ${page} / ${totalPages}`;
            } catch(e) {}
        }

        function prevItemPage() {
            if(currentItemPage > 1) searchItems(currentItemPage - 1);
        }

        function nextItemPage() {
            searchItems(currentItemPage + 1);
        }

        function openGiftItemModal(id, name) {
            document.getElementById('giftItemId').value = id;
            document.getElementById('giftItemNameLabel').innerText = name;
            document.getElementById('giftPlayerName').value = '';
            document.getElementById('giftItemQty').value = 1;
            document.getElementById('giftItemUpgrade').value = 0;
            document.getElementById('giftItemSys').value = 0;
            const modal = document.getElementById('modalGiftItem');
            modal.classList.remove('hidden');
            setTimeout(() => {
                modal.classList.remove('opacity-0');
                document.getElementById('modalGiftItemContent').classList.remove('scale-95');
            }, 10);
        }

        async function submitGiftItemByName() {
            const itemId = document.getElementById('giftItemId').value;
            const playerName = document.getElementById('giftPlayerName').value;
            const qty = parseInt(document.getElementById('giftItemQty').value) || 1;
            const upgrade = parseInt(document.getElementById('giftItemUpgrade').value) || 0;
            const sys = parseInt(document.getElementById('giftItemSys').value) || 0;
            const isLock = document.getElementById('giftItemLock').checked;
            
            if(!playerName) return showToast('Lỗi', 'Vui lòng nhập tên người nhận', 'red');
            
            try {
                const data = await apiCall('/players/gift-item-by-name', 'POST', { playerName, itemId, quantity: qty, upgrade, isLock, sys });
                showToast('Thành công', data.message);
                closeModal('modalGiftItem');
            } catch(e) {}
        }

        // ================= CLANS LOGIC =================
        let clans = [];
        
        async function loadClans(page = 1) {
            const search = document.getElementById('searchClanInput').value;
            try {
                const res = await apiCall(`/clans?page=${page}&q=${encodeURIComponent(search)}`);
                clans = res.data || [];
                const tbody = document.getElementById('clansTableBody');
                
                if (clans.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="6" class="p-8 text-center text-gray-500">Không tìm thấy gia tộc nào</td></tr>';
                    return;
                }
                
                tbody.innerHTML = clans.map(c => `
                    <tr class="hover:bg-dark-700 transition-colors">
                        <td class="p-4 font-mono text-gray-400">#${Number(c.id)}</td>
                        <td class="p-4 font-bold text-orange-400">${escapeHtml(c.name)}</td>
                        <td class="p-4 text-gray-300">${escapeHtml(c.main_name)}</td>
                        <td class="p-4 text-gray-400">${escapeHtml(c.assist_name || '-')}</td>
                        <td class="p-4"><span class="bg-gray-700 text-white px-2 py-1 rounded text-xs font-bold">Lv ${Number(c.level || 1)}</span></td>
                        <td class="p-4 text-right space-x-2">
                            <button onclick="openClanMembersModal(${Number(c.id)})" class="text-indigo-400 hover:text-indigo-300 p-2" title="Danh sách thành viên"><i class="fas fa-users"></i></button>
                            <button onclick="openUpdateClanModal(${Number(c.id)})" class="text-blue-400 hover:text-blue-300 p-2" title="Sửa thông tin"><i class="fas fa-edit"></i></button>
                            <button onclick="openAddMemberModal(${Number(c.id)})" class="text-green-400 hover:text-green-300 p-2" title="Thêm thành viên"><i class="fas fa-user-plus"></i></button>
                        </td>
                    </tr>
                `).join('');
            } catch (err) {}
        }

        function searchClans() {
            loadClans(1);
        }

        function openCreateClanModal() {
            Swal.fire({
                title: 'Tạo Gia Tộc',
                html: `
                    <input id="swal-clan-name" class="swal2-input" placeholder="Tên gia tộc">
                    <input id="swal-clan-main" class="swal2-input" placeholder="Tên tộc trưởng (Nhân vật)">
                `,
                focusConfirm: false,
                background: '#1f2937',
                color: '#fff',
                showCancelButton: true,
                confirmButtonText: 'Tạo Ngay',
                confirmButtonColor: '#10b981',
                preConfirm: () => {
                    return [
                        document.getElementById('swal-clan-name').value,
                        document.getElementById('swal-clan-main').value
                    ]
                }
            }).then(async (result) => {
                if (result.isConfirmed) {
                    const [name, main_name] = result.value;
                    try {
                        const data = await apiCall('/clans/create', 'POST', { name, main_name });
                        showToast('Thành công', data.message);
                        loadClans();
                    } catch (e) {
                        showToast('Lỗi', e.message, 'red');
                    }
                }
            });
        }

        function openUpdateClanModal(id) {
            const clan = clans.find(c => c.id === id);
            if(!clan) return;
            Swal.fire({
                title: 'Cập nhật Gia Tộc',
                html: `
                    <div class="mb-2 text-left text-sm text-gray-400">Tên Gia Tộc mới (để trống nếu giữ nguyên):</div>
                    <input id="swal-clan-name" class="swal2-input" value="${escapeHtml(clan.name)}">
                    <div class="mb-2 mt-4 text-left text-sm text-gray-400">Mô tả / Thông báo:</div>
                    <textarea id="swal-clan-alert" class="swal2-textarea" style="margin-top: 0">${escapeHtml(clan.alert || '')}</textarea>
                    <div class="mb-2 mt-4 text-left text-sm text-gray-400">Level:</div>
                    <input id="swal-clan-level" type="number" class="swal2-input" value="${Number(clan.level || 1)}">
                    <div class="mb-2 mt-4 text-left text-sm text-gray-400">Tên Tộc Trưởng mới (để trống nếu giữ nguyên):</div>
                    <input id="swal-clan-main" class="swal2-input" value="${escapeHtml(clan.main_name)}">
                    <div class="mb-2 mt-4 text-left text-sm text-gray-400">Tên Phó Tộc mới:</div>
                    <input id="swal-clan-assist" class="swal2-input" value="${escapeHtml(clan.assist_name || '')}">
                `,
                focusConfirm: false,
                background: '#1f2937',
                color: '#fff',
                showCancelButton: true,
                confirmButtonText: 'Cập nhật',
                confirmButtonColor: '#3b82f6',
                preConfirm: () => {
                    return [
                        document.getElementById('swal-clan-name').value,
                        document.getElementById('swal-clan-alert').value,
                        document.getElementById('swal-clan-level').value,
                        document.getElementById('swal-clan-main').value,
                        document.getElementById('swal-clan-assist').value
                    ]
                }
            }).then(async (result) => {
                if (result.isConfirmed) {
                    const [name, alert, level, main_name, assist_name] = result.value;
                    try {
                        const data = await apiCall('/clans/update', 'POST', { id, name, alert, level, main_name, assist_name });
                        showToast('Thành công', data.message);
                        loadClans();
                    } catch (e) {
                        showToast('Lỗi', e.message, 'red');
                    }
                }
            });
        }

        window.clanMembersList = [];
        window.removeClanMemberByIdx = function(id, idx) {
            const m = window.clanMembersList[idx];
            if (m) window.removeClanMember(id, m.name);
        };

        async function openClanMembersModal(id) {
            try {
                const members = await apiCall('/clans/' + id + '/members');
                window.clanMembersList = members;
                let html = '<div class="overflow-y-auto max-h-64 mt-4"><table class="w-full text-left text-sm text-gray-300"><thead><tr class="border-b border-gray-600"><th class="pb-2">Tên</th><th class="pb-2">Cấp độ</th><th class="pb-2">Chức vụ</th><th class="pb-2 text-right">Thao tác</th></tr></thead><tbody>';
                
                if (members.length === 0) {
                    html += '<tr><td colspan="4" class="py-4 text-center text-gray-500">Chưa có thành viên nào</td></tr>';
                } else {
                    members.forEach((m, idx) => {
                        let role = 'Thành viên';
                        if (m.type === 4) {
                            role = '<span class="text-red-400 font-bold">Tộc trưởng</span>';
                        } else if (m.type === 3) {
                            role = '<span class="text-orange-400 font-bold">Phó tộc</span>';
                        } else if (m.type === 2) {
                            role = '<span class="text-yellow-400 font-bold">Trưởng lão</span>';
                        } else if (m.type === 1) {
                            role = '<span class="text-blue-400 font-semibold">Ưu tú</span>';
                        }
                        html += `
                            <tr class="border-b border-gray-700">
                                <td class="py-2">${escapeHtml(m.name)}</td>
                                <td class="py-2">Lv ${Number(m.level || 1)}</td>
                                <td class="py-2">${role}</td>
                                <td class="py-2 text-right">
                                    <button onclick="removeClanMemberByIdx(${Number(id)}, ${idx})" class="text-red-400 hover:text-red-300"><i class="fas fa-user-minus"></i> Đuổi</button>
                                </td>
                            </tr>
                        `;
                    });
                }
                html += '</tbody></table></div>';
                
                Swal.fire({
                    title: 'Danh sách Thành Viên',
                    html: html,
                    background: '#1f2937',
                    color: '#fff',
                    showConfirmButton: false,
                    showCloseButton: true,
                    width: '600px'
                });
            } catch(e) {
                showToast('Lỗi', e.message, 'red');
            }
        }
        
        // Cần gán vào window để button html có thể gọi được khi modal đang mở
        window.removeClanMember = async function(id, member_name) {
            Swal.fire({
                title: 'Xác nhận',
                text: `Bạn có chắc chắn muốn đuổi ${member_name} khỏi gia tộc?`,
                icon: 'warning',
                background: '#1f2937',
                color: '#fff',
                showCancelButton: true,
                confirmButtonColor: '#d33',
                confirmButtonText: 'Đuổi ngay',
                cancelButtonText: 'Hủy'
            }).then(async (result) => {
                if (result.isConfirmed) {
                    try {
                        const data = await apiCall('/clans/remove-member', 'POST', { id, member_name });
                        showToast('Thành công', data.message);
                        // Refresh the members modal
                        openClanMembersModal(id);
                    } catch (e) {
                        showToast('Lỗi', e.message, 'red');
                    }
                }
            });
        }

        function openAddMemberModal(id) {
            Swal.fire({
                title: 'Thêm Thành Viên',
                input: 'text',
                inputLabel: 'Nhập tên nhân vật',
                inputPlaceholder: 'Tên nhân vật...',
                background: '#1f2937',
                color: '#fff',
                showCancelButton: true,
                confirmButtonText: 'Thêm',
                confirmButtonColor: '#10b981',
                inputValidator: (value) => {
                    if (!value) {
                        return 'Vui lòng nhập tên nhân vật!'
                    }
                }
            }).then(async (result) => {
                if (result.isConfirmed) {
                    const member_name = result.value;
                    try {
                        const data = await apiCall('/clans/add-member', 'POST', { id, member_name });
                        showToast('Thành công', data.message);
                        loadClans();
                    } catch (e) {
                        showToast('Lỗi', e.message, 'red');
                    }
                }
            });
        }
        
        window.itemDict = {};
        
        async function loadItemDict() {
            try {
                const dict = await apiCall('/items/dict');
                window.itemDict = dict;
            } catch(e) {}
        }

        function formatGiftcodeItems(itemsStr) {
            if (!itemsStr || itemsStr === '[]' || itemsStr.trim() === '') return '<span class="text-gray-500 italic">Không có</span>';
            try {
                const items = JSON.parse(itemsStr);
                return items.map(it => {
                    const name = escapeHtml(window.itemDict[it.id] || `Item_${it.id}`);
                    const lock = it.isLock ? '<i class="fas fa-lock text-red-400 text-xs ml-1"></i>' : '';
                    const upg = it.upgrade > 0 ? `<span class="text-yellow-400 ml-1">+${Number(it.upgrade)}</span>` : '';
                    return `<span class="inline-block bg-dark-800 border border-gray-600 rounded px-2 py-1 text-sm mr-2 mb-2">
                                <span class="text-purple-300 font-bold">${name}</span>
                                <span class="text-gray-400 ml-1">x${Number(it.quantity || 1)}</span>${upg}${lock}
                            </span>`;
                }).join('');
            } catch(e) {
                return '<span class="text-red-400">Lỗi JSON</span>';
            }
        }
        window.giftcodesList = [];
        async function loadGiftcodes() {
            if (Object.keys(window.itemDict).length === 0) await loadItemDict();
            const tbody = document.getElementById('giftcodesTableBody');
            tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-center text-gray-500">Đang tải...</td></tr>';
            try {
                const res = await apiCall('/giftcodes');
                tbody.innerHTML = '';
                window.giftcodesList = res.data;
                if(res.data.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-center text-gray-500">Chưa có mã Giftcode nào</td></tr>';
                    return;
                }
                res.data.forEach(g => {
                    tbody.innerHTML += `
                        <tr class="hover:bg-dark-700/50 transition-colors">
                            <td class="p-4 font-bold text-red-400">${escapeHtml(g.code)}</td>
                            <td class="p-4 text-blue-400">${Number(g.coin || 0).toLocaleString()}</td>
                            <td class="p-4 text-yellow-400">${Number(g.gold || 0).toLocaleString()}</td>
                            <td class="p-4 text-gray-300">${Number(g.yen || 0).toLocaleString()}</td>
                            <td class="p-4">${formatGiftcodeItems(g.items)}</td>
                            <td class="p-4 text-right whitespace-nowrap">
                                <button onclick="editGiftcode(${Number(g.id)})" class="bg-blue-900/40 hover:bg-blue-900/80 text-blue-400 px-3 py-2 rounded transition-colors mr-2" title="Sửa"><i class="fas fa-edit"></i></button>
                                <button onclick="deleteGiftcode(${Number(g.id)})" class="bg-red-900/40 hover:bg-red-900/80 text-red-400 px-3 py-2 rounded transition-colors" title="Xoá"><i class="fas fa-trash"></i></button>
                            </td>
                        </tr>
                    `;
                });
            } catch(e) {}
        }

        function openCreateGiftcode() {
            document.getElementById('editGcId').value = '';
            document.getElementById('newGcCode').value = '';
            document.getElementById('newGcCoin').value = 0;
            document.getElementById('newGcGold').value = 0;
            document.getElementById('newGcYen').value = 0;
            document.getElementById('newGcType').value = 1;
            
            document.getElementById('gcItemId').value = '';
            document.getElementById('gcItemUpgrade').value = 0;
            document.getElementById('gcItemQty').value = 1;
            document.getElementById('gcItemLock').checked = true;
            
            openModal('modalCreateGiftcode');
        }

        function editGiftcode(id) {
            const g = window.giftcodesList.find(x => x.id === id);
            if (!g) return;
            document.getElementById('editGcId').value = g.id;
            document.getElementById('newGcCode').value = g.code;
            document.getElementById('newGcCoin').value = g.coin;
            document.getElementById('newGcGold').value = g.gold;
            document.getElementById('newGcYen').value = g.yen;
            document.getElementById('newGcType').value = g.type;
            
            document.getElementById('gcItemId').value = '';
            document.getElementById('gcItemUpgrade').value = 0;
            document.getElementById('gcItemQty').value = 1;
            document.getElementById('gcItemLock').checked = true;
            
            try {
                const items = JSON.parse(g.items);
                if(items.length > 0) {
                    document.getElementById('gcItemId').value = items[0].id;
                    document.getElementById('gcItemUpgrade').value = items[0].upgrade || 0;
                    document.getElementById('gcItemQty').value = items[0].quantity || 1;
                    document.getElementById('gcItemLock').checked = items[0].isLock;
                }
            } catch(e) {}
            
            openModal('modalCreateGiftcode');
        }

        async function submitCreateGiftcode() {
            const id = document.getElementById('editGcId').value;
            const code = document.getElementById('newGcCode').value;
            const coin = document.getElementById('newGcCoin').value;
            const gold = document.getElementById('newGcGold').value;
            const yen = document.getElementById('newGcYen').value;
            const type = document.getElementById('newGcType').value;
            
            const itemId = document.getElementById('gcItemId').value;
            let items = [];
            
            if (itemId && itemId.trim() !== '') {
                items.push({
                    id: parseInt(itemId),
                    quantity: parseInt(document.getElementById('gcItemQty').value) || 1,
                    upgrade: parseInt(document.getElementById('gcItemUpgrade').value) || 0,
                    isLock: document.getElementById('gcItemLock').checked,
                    sys: 0,
                    expire: -1,
                    yen: 0,
                    options: []
                });
            }
            
            try {
                if (id) {
                    const data = await apiCall(`/giftcodes/${id}`, 'PUT', { code, coin, gold, yen, type, items });
                    showToast('Thành công', data.message);
                } else {
                    const data = await apiCall('/giftcodes', 'POST', { code, coin, gold, yen, type, items });
                    showToast('Thành công', data.message);
                }
                closeModal('modalCreateGiftcode');
                loadGiftcodes();
            } catch(e) {}
        }

        async function deleteGiftcode(id) {
            if(!confirm('Bạn có chắc chắn muốn xóa Giftcode này không?')) return;
            try {
                const data = await apiCall(`/giftcodes/${id}`, 'DELETE');
                showToast('Thành công', data.message);
                loadGiftcodes();
            } catch(e) {}
        }

        async function unstuckUser(id) {
            const msg = id === 'all' 
                ? 'CẢNH BÁO: Hành động này sẽ reset trạng thái online của TẤT CẢ TÀI KHOẢN trên Server (Chỉ dùng khi Server vừa khởi động lại). Bạn chắc chứ?' 
                : 'Bạn có muốn Kích Kẹt tài khoản này không?';
            if(!confirm(msg)) return;
            try {
                const data = await apiCall('/users/unstuck', 'POST', { id });
                showToast('Thành công', data.message);
            } catch(e) {}
        }

        // --- Config Settings APIs ---
        
        async function loadConfig() {
            document.getElementById('configRawContent').value = 'Đang tải...';
            try {
                const res = await apiCall('/config');
                const content = res.data;
                document.getElementById('configRawContent').value = content;
                
                // Parse for quick inputs
                document.getElementById('quickExp').value = extractConfigValue(content, 'game.server.exp');
                document.getElementById('quickUpgrade').value = extractConfigValue(content, 'game.upgrade.percent.add');
                document.getElementById('quickMaxLv').value = extractConfigValue(content, 'game.server.maxLV');
                document.getElementById('quickLimit').value = extractConfigValue(content, 'game.login.limit');
                document.getElementById('quickEvent').value = extractConfigValue(content, 'game.event');
            } catch(e) {}
        }

        function extractConfigValue(text, key) {
            const regex = new RegExp(`^${key}=(.*)$`, 'm');
            const match = text.match(regex);
            return match ? match[1].trim() : '';
        }

        function updateConfigText(key, newValue) {
            let text = document.getElementById('configRawContent').value;
            const regex = new RegExp(`^${key}=.*$`, 'm');
            if (regex.test(text)) {
                text = text.replace(regex, `${key}=${newValue}`);
            } else {
                text += `\n${key}=${newValue}`;
            }
            document.getElementById('configRawContent').value = text;
        }

        async function saveAndRestartServer() {
            if(!confirm('CẢNH BÁO: Game Server sẽ khởi động lại ngay lập tức và toàn bộ người chơi sẽ bị mất kết nối.\nBạn có chắc chắn muốn Lưu và Khởi Động Lại?')) return;
            
            const btn = document.getElementById('btnSaveConfig');
            btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i> Đang xử lý...';
            btn.disabled = true;
            
            const content = document.getElementById('configRawContent').value;
            try {
                const data = await apiCall('/config', 'POST', { content });
                showToast('Thành công', data.message);
            } catch(e) {}
            
            btn.innerHTML = '<i class="fas fa-power-off mr-2"></i> Lưu & Khởi Động Lại Game Server';
            btn.disabled = false;
        }
    