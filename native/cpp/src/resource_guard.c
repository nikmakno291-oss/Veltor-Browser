#include "veltor/resource_guard.h"
int veltor_within_resource_budget(size_t requested, size_t maximum) {
    return requested <= maximum ? 1 : 0;
}
