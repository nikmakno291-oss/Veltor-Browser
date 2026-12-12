#ifndef VELTOR_RESOURCE_GUARD_H
#define VELTOR_RESOURCE_GUARD_H
#include <stddef.h>
#ifdef __cplusplus
extern "C" {
#endif
/* Returns 1 when the requested byte count is within the configured budget. */
int veltor_within_resource_budget(size_t requested, size_t maximum);
#ifdef __cplusplus
}
#endif
#endif
