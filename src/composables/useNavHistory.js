// src/composables/useNavHistory.js —— 前进/后退历史栈
//
// 为什么不直接用 window.history / router.go：
//   Electron 用 file:// 加载 + hash 路由，window.history.length 在导航时不会可靠变化，
//   也无法区分「新导航」和「后退」，所以自己维护一条栈 + 指针。
import { computed, ref } from 'vue';
import router from '@/router';

const stack = ref([]);      // 访问过的 fullPath 列表
const pointer = ref(-1);    // 当前所在位置
let navigatingBySelf = false;   // 标记「本次导航是前进/后退触发的」

const record = (to) => {
    const path = to.fullPath || to.path || '/';

    if (navigatingBySelf) {
        // 前进/后退：只移动指针，不新增记录
        navigatingBySelf = false;
        return;
    }

    // 同一路径重复进入不重复记录
    if (stack.value[pointer.value] === path) return;

    // 新导航：截断当前指针之后的历史，再压入
    if (pointer.value < stack.value.length - 1) {
        stack.value = stack.value.slice(0, pointer.value + 1);
    }
    stack.value.push(path);
    pointer.value = stack.value.length - 1;
};

const canBack = computed(() => pointer.value > 0);
const canForward = computed(() => pointer.value >= 0 && pointer.value < stack.value.length - 1);

const go = (delta) => {
    const target = pointer.value + delta;
    if (target < 0 || target >= stack.value.length) return;

    const path = stack.value[target];
    pointer.value = target;
    navigatingBySelf = true;

    // 用 push/replace 定位到目标路径（而不是 router.go，避免依赖浏览器历史）
    router.push(path).catch(() => {
        navigatingBySelf = false;
    });
};

export const back = () => go(-1);
export const forward = () => go(1);

export const useNavHistory = () => {
    return { canBack, canForward, back, forward, stack, pointer };
};

// 初始化：把第一个路由记进栈
export const initNavHistory = () => {
    if (stack.value.length) return;
    const cur = router.currentRoute.value;
    stack.value = [cur.fullPath || '/'];
    pointer.value = 0;
    router.afterEach((to) => record(to));
};

export default useNavHistory;
