/* Actual driver functions and PM callback table, with contract stubs only.
 * No real PCI, interrupts, firmware, workqueue or Hibernate integration.
 */
#include <assert.h>
#include <errno.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

typedef uint32_t u32;
typedef long ktime_t;
typedef struct { int event; } pm_message_t;
enum { PM_EVENT_SUSPEND, PM_EVENT_FREEZE, PM_EVENT_HIBERNATE,
       PM_EVENT_RESUME, PM_EVENT_THAW, PM_EVENT_RESTORE };
#define PMSG_SUSPEND ((pm_message_t){ PM_EVENT_SUSPEND })
#define PMSG_FREEZE ((pm_message_t){ PM_EVENT_FREEZE })
#define PMSG_HIBERNATE ((pm_message_t){ PM_EVENT_HIBERNATE })
#define PMSG_RESUME ((pm_message_t){ PM_EVENT_RESUME })
#define PMSG_THAW ((pm_message_t){ PM_EVENT_THAW })
#define PMSG_RESTORE ((pm_message_t){ PM_EVENT_RESTORE })
enum { PM_SUSPEND_TO_IDLE, PM_SUSPEND_MEM };
static int pm_suspend_target_state;
#define BIT(n) (1U << (n))
/* UPSTREAM_STATE_DEFINITIONS */
#define BTINTEL_PCIE_CSR_BOOT_STAGE_REG 1
#define BTINTEL_PCIE_CSR_MSIX_HW_INT_CAUSES 2
#define BTINTEL_PCIE_MSIX_HW_INT_CAUSES_GP0 BIT(0)
#define BTINTEL_PCIE_DX_TRANSITION_MAX_RETRIES 3
#if !HAVE_RX_REARM
#define BTINTEL_PCIE_CORE_HALTED 0
#endif
#define BTINTEL_PCIE_IOSF_PRR_FLR 0
#define BTINTEL_PCIE_TRIGGER_REASON_FW_ASSERT 1

struct btintel_pcie_data;
struct pci_dev { struct btintel_pcie_data *data; };
struct device { struct pci_dev *pci; };
struct btintel_pcie_data {
    struct pci_dev *pdev;
    void *hdev;
    unsigned long flags;
    int gp0_wait_q;
#if HAVE_RX_REARM
    int alive_intr_ctxt, irq_lock, mbox_parse_wait_q;
#endif
    bool gp0_received;
    u32 boot_stage_cache;
};
struct dev_pm_ops {
    int (*suspend)(struct device *), (*resume)(struct device *);
    int (*freeze)(struct device *), (*thaw)(struct device *);
    int (*poweroff)(struct device *), (*restore)(struct device *);
};
static struct pci_dev pci;
static struct device dev = { &pci };
static struct btintel_pcie_data data;
static u32 hardware_state;
static int reads, writes, clears, resets, dumps, errors, transitions, dx_result;
static u32 requested_state;
static bool deliver_irq, controller_error, controller_halted;
#if HAVE_RX_REARM
static int rx_starts, rx_result, ia_resets, mailbox_wakes;
static bool irq_arms_rx;
#endif
static struct pci_dev *to_pci_dev(struct device *d) { return d->pci; }
static struct btintel_pcie_data *pci_get_drvdata(struct pci_dev *p) { return p->data; }
static ktime_t ktime_get(void) { return 0; }
static long long ktime_to_us(ktime_t t) { return t; }
static void log_stub(void *hdev, const char *fmt, ...) { (void)hdev; (void)fmt; }
#define bt_dev_dbg(...) log_stub(__VA_ARGS__)
#define bt_dev_warn(...) log_stub(__VA_ARGS__)
#define bt_dev_err(...) (errors++, log_stub(__VA_ARGS__))
#define msecs_to_jiffies(ms) (ms)
#define wait_event_timeout(queue, condition, timeout) \
    ((void)(queue), (void)(timeout), (condition) ? 1L : 0L)
static void btintel_pcie_wr_sleep_cntrl(struct btintel_pcie_data *d, u32 state)
{
    writes++;
    requested_state = state;
    d->gp0_received = deliver_irq;
#if HAVE_RX_REARM
    if (deliver_irq && irq_arms_rx)
        d->alive_intr_ctxt = state == BTINTEL_PCIE_STATE_D0 ?
                            BTINTEL_PCIE_D0 : BTINTEL_PCIE_D3;
#endif
}
#if HAVE_RX_REARM
static void btintel_pcie_wr_reg32(struct btintel_pcie_data *d, u32 reg, u32 bits)
#else
static void btintel_pcie_clr_reg_bits(struct btintel_pcie_data *d, u32 reg, u32 bits)
#endif
{
    (void)d;
    assert(reg == BTINTEL_PCIE_CSR_MSIX_HW_INT_CAUSES);
    assert(bits == BTINTEL_PCIE_MSIX_HW_INT_CAUSES_GP0);
    clears++;
}
static u32 btintel_pcie_rd_reg32(struct btintel_pcie_data *d, u32 reg)
{
    (void)d; assert(reg == BTINTEL_PCIE_CSR_BOOT_STAGE_REG); reads++;
    return hardware_state;
}
static bool btintel_pcie_in_error(struct btintel_pcie_data *d)
{
    (void)d; return controller_error;
}
static bool btintel_pcie_in_device_halt(struct btintel_pcie_data *d)
{
    (void)d; return controller_halted;
}
static void set_bit(int bit, unsigned long *flags) { *flags |= 1UL << bit; }
#if HAVE_RX_REARM
static bool test_and_clear_bit(int bit, unsigned long *flags)
{
    bool was_set = (*flags & (1UL << bit)) != 0;
    *flags &= ~(1UL << bit);
    return was_set;
}
static void spin_lock(int *lock) { assert(*lock == 0); *lock = 1; }
static void spin_unlock(int *lock) { assert(*lock == 1); *lock = 0; }
static void btintel_pcie_reset_ia(struct btintel_pcie_data *d)
{
    assert(d->irq_lock == 0); ia_resets++;
}
static int btintel_pcie_start_rx(struct btintel_pcie_data *d)
{
    assert(d->irq_lock == 0); rx_starts++; return rx_result;
}
static void wake_up(int *queue)
{
    assert(queue == &data.mbox_parse_wait_q); mailbox_wakes++;
}
#endif
static void btintel_pcie_request_reset(struct btintel_pcie_data *d, int type)
{
    (void)d; assert(type == BTINTEL_PCIE_IOSF_PRR_FLR); resets++;
}
static void btintel_pcie_queue_coredump(struct btintel_pcie_data *d, int reason)
{
    (void)d; assert(reason == BTINTEL_PCIE_TRIGGER_REASON_FW_ASSERT); dumps++;
}

/* UPSTREAM_DSTATE_FUNCTIONS */

static int fake_dxstate(struct btintel_pcie_data *d, u32 state)
{
    (void)d; requested_state = state; transitions++; return dx_result;
}
#define btintel_pcie_set_dxstate fake_dxstate
/* UPSTREAM_PM_CALLBACKS */
#undef btintel_pcie_set_dxstate

static void fresh(void)
{
    data = (struct btintel_pcie_data){ .pdev = &pci };
    pci.data = &data;
    reads = writes = clears = resets = dumps = errors = transitions = dx_result = 0;
    hardware_state = requested_state = 0;
    deliver_irq = controller_error = controller_halted = false;
    pm_suspend_target_state = PM_SUSPEND_TO_IDLE;
#if HAVE_RX_REARM
    rx_starts = rx_result = ia_resets = mailbox_wakes = 0;
    irq_arms_rx = true;
    data.alive_intr_ctxt = BTINTEL_PCIE_D3;
#endif
}

int main(void)
{
    fresh();
    assert(btintel_pcie_pm_ops.freeze(&dev) == 0);
    assert(requested_state == BTINTEL_PCIE_STATE_D3_COLD);
    transitions = 0;
    assert(btintel_pcie_pm_ops.thaw(&dev) == 0);
    assert(resets == 0 && transitions == 1);
    assert(requested_state == BTINTEL_PCIE_STATE_D0);

    fresh();
    assert(btintel_pcie_pm_ops.freeze(&dev) == 0);
    transitions = 0;
    assert(btintel_pcie_pm_ops.restore(&dev) == 0);
    assert(resets == 1 && transitions == 0 && data.flags != 0);

    fresh();
    assert(btintel_pcie_pm_ops.poweroff(&dev) == 0);
    assert(requested_state == BTINTEL_PCIE_STATE_D3_COLD);
    assert(btintel_pcie_pm_ops.restore(&dev) == 0 && resets == 1);

    fresh();
    assert(btintel_pcie_pm_ops.suspend(&dev) == 0);
    assert(requested_state == BTINTEL_PCIE_STATE_D3_HOT);
    assert(btintel_pcie_pm_ops.resume(&dev) == 0);
    assert(requested_state == BTINTEL_PCIE_STATE_D0 && resets == 0);

    fresh();
    pm_suspend_target_state = PM_SUSPEND_MEM;
    assert(btintel_pcie_pm_ops.suspend(&dev) == 0);
    assert(requested_state == BTINTEL_PCIE_STATE_D3_COLD);
    transitions = 0;
    assert(btintel_pcie_pm_ops.resume(&dev) == 0);
    assert(resets == 1 && transitions == 0);

    fresh();
    dx_result = -EBUSY;
    assert(btintel_pcie_pm_ops.suspend(&dev) == -EBUSY);
    assert(resets == 0);
    assert(btintel_pcie_pm_ops.resume(&dev) == -EBUSY);
    assert(resets == 0 && dumps == 0);

    for (int halted = 0; halted < 2; halted++) {
        fresh();
        assert(btintel_pcie_pm_ops.suspend(&dev) == 0);
        dx_result = -EBUSY;
        controller_halted = halted;
        controller_error = !halted;
        assert(btintel_pcie_pm_ops.resume(&dev) == -EBUSY);
        assert(resets == 1 && dumps == 1 && data.flags != 0);
    }

    /* Missed IRQ, but hardware reached the requested state: stale cache must
     * not force EBUSY. Exercise the actual set_dxstate(), not fake_dxstate(). */
    for (int d3 = 0; d3 < 2; d3++) {
        fresh();
        hardware_state = d3 ? BTINTEL_PCIE_CSR_BOOT_STAGE_D3_STATE_READY : 0;
        data.boot_stage_cache = d3 ? 0 : BTINTEL_PCIE_CSR_BOOT_STAGE_D3_STATE_READY;
#if HAVE_RX_REARM
        data.alive_intr_ctxt = d3 ? BTINTEL_PCIE_D0 : BTINTEL_PCIE_D3;
#endif
        u32 target = d3 ? BTINTEL_PCIE_STATE_D3_COLD : BTINTEL_PCIE_STATE_D0;
        assert(btintel_pcie_set_dxstate(&data, target) == 0);
        assert(writes == 1 && reads == 1 && clears == 1);
#if HAVE_RX_REARM
        assert(data.alive_intr_ctxt == (d3 ? BTINTEL_PCIE_D3 : BTINTEL_PCIE_D0));
        assert(rx_starts == !d3 && ia_resets == !d3 && mailbox_wakes == 0);
#endif
    }

    fresh();
    hardware_state = data.boot_stage_cache = BTINTEL_PCIE_CSR_BOOT_STAGE_D3_STATE_READY;
    assert(btintel_pcie_set_dxstate(&data, BTINTEL_PCIE_STATE_D0) == -EBUSY);
    assert(writes == 3 && clears == 3);

    fresh();
    deliver_irq = true;
    assert(btintel_pcie_set_dxstate(&data, BTINTEL_PCIE_STATE_D0) == 0);
    /* Newer source verifies the register even when a GP0 was delivered. */
    assert(writes == 1 && reads == HAVE_RX_REARM && clears == 0);
#if HAVE_RX_REARM
    assert(rx_starts == 0 && ia_resets == 0);

    fresh();
    data.alive_intr_ctxt = BTINTEL_PCIE_D0;
    assert(btintel_pcie_set_dxstate(&data, BTINTEL_PCIE_STATE_D0) == 0);
    assert(rx_starts == 0 && ia_resets == 0);

    fresh();
    rx_result = -EIO;
    assert(btintel_pcie_set_dxstate(&data, BTINTEL_PCIE_STATE_D0) == -EIO);
    assert(rx_starts == 1 && ia_resets == 1);

    fresh();
    set_bit(BTINTEL_PCIE_MBOX_PARSE_PENDING, &data.flags);
    assert(btintel_pcie_set_dxstate(&data, BTINTEL_PCIE_STATE_D0) == 0);
    assert(!(data.flags & (1UL << BTINTEL_PCIE_MBOX_PARSE_PENDING)));
    assert(data.flags & (1UL << BTINTEL_PCIE_MBOX_PARSE_READY));
    assert(mailbox_wakes == 1);

    fresh();
    deliver_irq = true;
    irq_arms_rx = false;
    assert(btintel_pcie_set_dxstate(&data, BTINTEL_PCIE_STATE_D0) == 0);
    assert(rx_starts == 1 && ia_resets == 1);

    fresh();
    deliver_irq = true;
    hardware_state = BTINTEL_PCIE_CSR_BOOT_STAGE_D3_STATE_READY;
    assert(btintel_pcie_set_dxstate(&data, BTINTEL_PCIE_STATE_D0) == -EBUSY);
    assert(writes == 3 && reads == 3 && clears == 0 && rx_starts == 0);
#endif
    puts("PASS: fixed PM/D-state contracts (plus RX/mailbox/IRQ cases on newer source)");
    return 0;
}
